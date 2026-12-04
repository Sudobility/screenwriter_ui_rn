import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  useEditorSelection,
  type ScriptEditorHost,
} from '@sudobility/writing_ui_rn';
import {
  applyLineAlternate,
  runLineAlternates,
  type NoteFixContext,
} from '@sudobility/screenwriter_lib';
import { useAiActions } from '../hooks/useAiActions';
import { AiNotices } from './AiNotices';
import { AiRunButton } from './AiRunButton';

/** Pre-localized copy for {@link AlternatesSection}; defaults match the web wording. */
export interface AlternatesLabels {
  heading: string;
  blurb: string;
  run: string;
  noCaret: string;
  noLine: string;
  stale: string;
  replaced: string;
  failed: string;
}

const DEFAULT_LABELS: AlternatesLabels = {
  heading: 'Alternate lines',
  blurb:
    'A few other ways to write the line under the caret. Pick one to replace it.',
  run: 'Suggest alternates',
  noCaret: 'Put the caret on a line first.',
  noLine: 'Put the caret on an action, dialogue or similar line.',
  stale: 'The line changed since — generate alternates again.',
  replaced: 'Line replaced.',
  failed: 'Could not replace the line.',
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
  msg: { fontSize: 12, color: '#737373' },
  options: { gap: 6 },
  option: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#ffffff',
    borderRadius: 4,
    padding: 8,
  },
  optionText: { fontSize: 12, color: '#111827' },
});

/**
 * Line alternates: several AI rewrites of the line under the caret. The writer picks one and it replaces the line
 * (as an ordinary command) — refused if the line changed since the AI saw it. Native mirror of the web section.
 */
export function AlternatesSection({
  host,
  onJumpTo,
  labels,
}: {
  host: ScriptEditorHost;
  onJumpTo(sceneId: string): void;
  labels?: Partial<AlternatesLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const ai = useAiActions();
  const selection = useEditorSelection(host);
  const targetId = selection?.head.elementId
    ? String(selection.head.elementId)
    : undefined;
  const [state, setState] = useState<{
    ctx: NoteFixContext;
    targetId: string;
    stored: string;
    options: string[];
  } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const run = async () => {
    setState(null);
    setMsg(null);
    if (!targetId) {
      setMsg(l.noCaret);
      return;
    }
    const out = await runLineAlternates(ai, host, targetId);
    if (out.status === 'no-line') {
      setMsg(l.noLine);
      return;
    }
    if (out.status === 'ok')
      setState({
        ctx: out.ctx,
        targetId,
        stored: out.stored,
        options: out.options,
      });
  };

  const choose = (text: string) => {
    if (!state) return;
    const r = applyLineAlternate(
      host,
      state.ctx,
      state.targetId,
      state.stored,
      text
    );
    setState(null);
    if (r.status === 'stale') setMsg(l.stale);
    else if (r.status === 'ok') {
      setMsg(l.replaced);
      onJumpTo(r.sceneId);
    } else setMsg(l.failed);
  };

  return (
    <View style={styles.root} testID='ai-alternates-section'>
      <Text style={styles.heading}>{l.heading}</Text>
      <Text style={styles.blurb}>{l.blurb}</Text>
      <AiRunButton
        label={l.run}
        busy={ai.busy}
        disabled={!ai.available}
        onPress={() => void run()}
        testID='ai-alternates-button'
      />
      <AiNotices ai={ai} showTestBanner={false} />
      {msg ? (
        <Text style={styles.msg} testID='ai-alternates-msg'>
          {msg}
        </Text>
      ) : null}
      {state ? (
        <View style={styles.options} testID='ai-alternates-options'>
          {state.options.map((o, i) => (
            <Pressable
              key={i}
              testID='ai-alternates-option'
              accessibilityRole='button'
              style={styles.option}
              onPress={() => choose(o)}
            >
              <Text style={styles.optionText}>{o}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}
