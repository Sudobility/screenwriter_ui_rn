import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import type {
  AgentActResult,
  AgentOperation,
} from '@sudobility/screenwriter_types';
import { runAgentAct, applyAgentOperation } from '@sudobility/screenwriter_lib';
import { useAiActions } from '../hooks/useAiActions';
import { AiNotices } from './AiNotices';
import { AiRunButton } from './AiRunButton';

const describe = (op: AgentOperation): string =>
  op.kind === 'comment'
    ? `Comment (${op.category}): ${op.body}${op.suggestion ? ` — ${op.suggestion}` : ''}`
    : `Rename character “${op.from}” → “${op.to}” everywhere`;

/** Pre-localized copy for {@link AgentActSection}; defaults match the web wording. */
export interface AgentActLabels {
  heading: string;
  blurb: string;
  placeholder: string;
  propose: string;
  apply: string;
  noActions: string;
}

const DEFAULT_LABELS: AgentActLabels = {
  heading: 'Ask the AI to act',
  blurb:
    'Describe a change (“flag the slow scenes”, “rename Quinn to Quinlan”). The AI proposes steps; nothing happens until you apply each one.',
  placeholder: 'What should the AI do?',
  propose: 'Propose',
  apply: 'Apply',
  noActions: 'No actions proposed.',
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
  result: {
    gap: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#ffffff',
    borderRadius: 6,
    padding: 8,
  },
  message: { fontSize: 12, color: '#374151' },
  op: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#fafafa',
    borderRadius: 4,
    padding: 6,
  },
  opText: { flex: 1, fontSize: 12, color: '#262626' },
  opDone: { color: '#737373' },
  empty: { fontSize: 12, color: '#737373' },
  applyBtn: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    backgroundColor: '#ffffff',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  applyText: { fontSize: 12, color: '#111827' },
  applyDisabled: { opacity: 0.4 },
});

/**
 * The AI agent that can ACT: it turns an instruction into a plan + typed operations (flag a scene with a comment,
 * rename a character). It never changes anything on its own — the writer applies each operation, and every apply is
 * an ordinary undoable command. Native mirror of the web `AgentActSection`.
 */
export function AgentActSection({
  host,
  onJumpTo,
  labels,
}: {
  host: ScriptEditorHost;
  onJumpTo(sceneId: string): void;
  labels?: Partial<AgentActLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const ai = useAiActions();
  const [instruction, setInstruction] = useState('');
  const [result, setResult] = useState<AgentActResult | null>(null);
  const [done, setDone] = useState<Record<number, string>>({});

  const headingOf = useMemo(
    () =>
      new Map(
        host.model.scenes().map(s => [String(s.id), s.headingText || 'a scene'])
      ),
    // `result` triggers a refresh of the heading map after the agent applies changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [host, result]
  );

  const propose = async () => {
    if (!instruction.trim()) return;
    setResult(null);
    setDone({});
    const out = await runAgentAct(ai, host, instruction);
    if (out.status === 'ok') setResult(out.result);
  };

  const applyOp = (op: AgentOperation, i: number) => {
    const { message, jumpToSceneId } = applyAgentOperation(host, op);
    setDone(d => ({ ...d, [i]: message }));
    if (jumpToSceneId) onJumpTo(jumpToSceneId);
  };

  return (
    <View style={styles.root} testID='ai-agent-section'>
      <Text style={styles.heading}>{l.heading}</Text>
      <Text style={styles.blurb}>{l.blurb}</Text>
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          testID='ai-agent-input'
          value={instruction}
          onChangeText={setInstruction}
          placeholder={l.placeholder}
          editable={!ai.busy}
          onSubmitEditing={() => void propose()}
          returnKeyType='go'
        />
        <AiRunButton
          label={l.propose}
          busy={ai.busy}
          disabled={!ai.available || !instruction.trim()}
          onPress={() => void propose()}
          testID='ai-agent-propose'
        />
      </View>
      <AiNotices ai={ai} showTestBanner={false} />
      {result ? (
        <View style={styles.result} testID='ai-agent-result'>
          <Text style={styles.message} testID='ai-agent-message'>
            {result.message}
          </Text>
          {result.operations.length === 0 ? (
            <Text style={styles.empty}>{l.noActions}</Text>
          ) : (
            result.operations.map((op, i) => (
              <View key={i} style={styles.op} testID='ai-agent-op'>
                <Text style={styles.opText}>
                  {op.kind === 'comment'
                    ? describe(op).replace(
                        op.sceneId,
                        headingOf.get(op.sceneId) ?? op.sceneId
                      )
                    : describe(op)}
                  {done[i] ? (
                    <Text
                      style={styles.opDone}
                      testID='ai-agent-op-done'
                    >{`  ✓ ${done[i]}`}</Text>
                  ) : null}
                </Text>
                <Pressable
                  accessibilityRole='button'
                  accessibilityLabel={l.apply}
                  disabled={!!done[i]}
                  testID='ai-agent-op-apply'
                  onPress={() => applyOp(op, i)}
                  style={[
                    styles.applyBtn,
                    done[i] ? styles.applyDisabled : null,
                  ]}
                >
                  <Text style={styles.applyText}>{l.apply}</Text>
                </Pressable>
              </View>
            ))
          )}
        </View>
      ) : null}
    </View>
  );
}
