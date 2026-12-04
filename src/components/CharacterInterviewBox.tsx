import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import type {
  AssistantRole,
  VoiceProfile,
} from '@sudobility/screenwriter_types';
import { runCharacterInterview } from '@sudobility/screenwriter_lib';
import { useAiActions } from '../hooks/useAiActions';
import { AiNotices } from './AiNotices';
import { AiRunButton } from './AiRunButton';

const HISTORY_TURNS = 8;
type Msg = { role: AssistantRole; text: string };

/** Pre-localized copy for {@link CharacterInterviewBox}; defaults match the web wording. */
export interface CharacterInterviewLabels {
  heading: (name: string) => string;
  blurb: (name: string) => string;
  placeholder: (name: string) => string;
  ask: string;
  you: string;
}

const DEFAULT_LABELS: CharacterInterviewLabels = {
  heading: name => `Interview ${name}`,
  blurb: name =>
    `Ask ${name} a question; they answer in character. Read-only — it never changes the script.`,
  placeholder: name => `Ask ${name} something…`,
  ask: 'Ask',
  you: 'You: ',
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
    maxHeight: 224,
    gap: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#ffffff',
    borderRadius: 6,
    padding: 8,
  },
  user: { fontSize: 12, fontWeight: '500', color: '#111827' },
  assistant: { fontSize: 12, color: '#262626' },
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
 * Interview a character: a chat role-played in their voice, grounded in their own lines (and voice profile, if one
 * exists). Read-only — never a change to the script. Native mirror of the web `CharacterInterviewBox`.
 */
export function CharacterInterviewBox({
  host,
  name,
  aliases,
  profile,
  labels,
}: {
  host: ScriptEditorHost;
  name: string;
  aliases: string[];
  profile: VoiceProfile | null;
  labels?: Partial<CharacterInterviewLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const ai = useAiActions();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState('');

  const ask = async () => {
    const question = draft.trim();
    if (!question) return;
    const history = messages
      .slice(-HISTORY_TURNS)
      .map(m => ({ role: m.role, text: m.text }));
    setMessages(prev => [...prev, { role: 'user', text: question }]);
    setDraft('');
    const out = await runCharacterInterview(
      ai,
      host,
      name,
      aliases,
      question,
      profile,
      history
    );
    if (out.status === 'ok')
      setMessages(prev => [
        ...prev,
        { role: 'assistant', text: out.result.answer },
      ]);
  };

  return (
    <View style={styles.root} testID='ai-interview-box'>
      <Text style={styles.heading}>{l.heading(name)}</Text>
      <Text style={styles.blurb}>{l.blurb(name)}</Text>
      {messages.length > 0 ? (
        <ScrollView style={styles.messages} testID='ai-interview-messages'>
          {messages.map((m, i) => (
            <Text
              key={i}
              style={m.role === 'user' ? styles.user : styles.assistant}
              testID='ai-interview-message'
            >
              {m.role === 'user' ? l.you : `${name}: `}
              {m.text}
            </Text>
          ))}
        </ScrollView>
      ) : null}
      <AiNotices ai={ai} showTestBanner={false} />
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          testID='ai-interview-input'
          value={draft}
          onChangeText={setDraft}
          placeholder={l.placeholder(name)}
          editable={!ai.busy}
          onSubmitEditing={() => void ask()}
          returnKeyType='send'
        />
        <AiRunButton
          label={l.ask}
          busy={ai.busy}
          disabled={!ai.available || !draft.trim()}
          onPress={() => void ask()}
          testID='ai-interview-send'
        />
      </View>
    </View>
  );
}
