import { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import type { AssistantRole } from '@sudobility/screenwriter_types';
import { runAssistant } from '@sudobility/screenwriter_lib';
import { useAiActions } from '../hooks/useAiActions';
import { AiNotices } from './AiNotices';
import { AiRunButton } from './AiRunButton';

const HISTORY_TURNS = 8;
type Msg = {
  role: AssistantRole;
  text: string;
  refs?: { sceneId: string; why: string }[];
};

/** Pre-localized copy for {@link AssistantSection}; defaults match the web wording. */
export interface AssistantLabels {
  heading: string;
  blurb: string;
  placeholder: string;
  ask: string;
  you: string;
  noScript: string;
}

const DEFAULT_LABELS: AssistantLabels = {
  heading: 'Ask about the script',
  blurb:
    'Questions only — the assistant answers from the script and cites scenes. It never changes the script.',
  placeholder: 'Ask a question about the script…',
  ask: 'Ask',
  you: 'You: ',
  noScript: 'There is no script yet to ask about.',
};

const styles = StyleSheet.create({
  root: { gap: 8 },
  heading: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    color: '#737373',
  },
  blurb: { fontSize: 12, color: '#525252' },
  messages: {
    maxHeight: 256,
    gap: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#ffffff',
    borderRadius: 6,
    padding: 8,
  },
  user: { fontSize: 12, fontWeight: '500', color: '#111827' },
  assistant: { fontSize: 12, color: '#262626' },
  refs: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 2 },
  ref: {
    backgroundColor: '#f5f5f5',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  refText: { fontSize: 10, color: '#374151' },
  inputRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 12,
    color: '#111827',
  },
});

/**
 * A read-only assistant that answers questions about the script, grounded in the scenes and citing them as jump
 * links. It does not change the script. Native mirror of the web `AssistantSection`.
 */
export function AssistantSection({
  host,
  onJumpTo,
  labels,
}: {
  host: ScriptEditorHost;
  onJumpTo(sceneId: string): void;
  labels?: Partial<AssistantLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const ai = useAiActions();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState('');

  const scenes = host.model.scenes();
  const headingOf = useMemo(
    () =>
      new Map(
        scenes.map(s => [String(s.id), s.headingText || 'Untitled scene'])
      ),
    [scenes]
  );

  const ask = async () => {
    const question = draft.trim();
    if (!question) return;
    const history = messages
      .slice(-HISTORY_TURNS)
      .map(m => ({ role: m.role, text: m.text }));
    setMessages(prev => [...prev, { role: 'user', text: question }]);
    setDraft('');
    const out = await runAssistant(ai, host, question, history);
    if (out.status === 'empty') {
      setMessages(prev => [...prev, { role: 'assistant', text: l.noScript }]);
      return;
    }
    if (out.status === 'ok')
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          text: out.result.answer,
          refs: out.result.references,
        },
      ]);
  };

  return (
    <View style={styles.root} testID='ai-assistant-section'>
      <Text style={styles.heading}>{l.heading}</Text>
      <Text style={styles.blurb}>{l.blurb}</Text>
      {messages.length > 0 ? (
        <ScrollView style={styles.messages} testID='ai-assistant-messages'>
          {messages.map((m, i) => (
            <View key={i} testID='ai-assistant-message'>
              <Text style={m.role === 'user' ? styles.user : styles.assistant}>
                {m.role === 'user' ? l.you : ''}
                {m.text}
              </Text>
              {m.refs && m.refs.length > 0 ? (
                <View style={styles.refs}>
                  {m.refs.map(r => (
                    <Pressable
                      key={r.sceneId}
                      testID='ai-assistant-ref'
                      accessibilityRole='button'
                      accessibilityLabel={r.why}
                      style={styles.ref}
                      onPress={() => onJumpTo(r.sceneId)}
                    >
                      <Text style={styles.refText}>
                        {headingOf.get(r.sceneId) ?? r.sceneId}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          ))}
        </ScrollView>
      ) : null}
      <AiNotices ai={ai} showTestBanner={false} />
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          testID='ai-assistant-input'
          value={draft}
          onChangeText={setDraft}
          placeholder={l.placeholder}
          editable={!ai.busy}
          onSubmitEditing={() => void ask()}
          returnKeyType='send'
        />
        <AiRunButton
          label={l.ask}
          busy={ai.busy}
          disabled={!ai.available || !draft.trim()}
          onPress={() => void ask()}
          testID='ai-assistant-send'
        />
      </View>
    </View>
  );
}
