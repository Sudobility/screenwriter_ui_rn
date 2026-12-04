import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { AiNote, NoteFixSuggestion } from '@sudobility/screenwriter_types';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import {
  applyFix,
  fixEdits,
  noteFixContext,
  runSuggestNoteFix,
  type NoteFixContext,
} from '@sudobility/screenwriter_lib';
import { useAiActions } from '../hooks/useAiActions';
import { AiNotices } from './AiNotices';
import { AiRunButton } from './AiRunButton';
import { FixFormattingButton } from './FixFormattingButton';
import { WordDiff } from './WordDiff';

const TYPE_LABEL = {
  action: 'Action',
  character: 'Character',
  parenthetical: 'Parenthetical',
  dialogue: 'Dialogue',
  transition: 'Transition',
} as const;

/** Pre-localized copy for {@link NoteFixes}; defaults match the web wording. */
export interface NoteFixesLabels {
  suggest: string;
  suggestOther: string;
  thinking: string;
  aboutWhole: string;
  noScene: string;
  noFix: string;
  staleOnApply: string;
  applied: (summary: string) => string;
  fix: (n: number, summary: string) => string;
  removed: string;
  accept: string;
  show: string;
  dismiss: string;
}

const DEFAULT_LABELS: NoteFixesLabels = {
  suggest: 'Suggest fixes',
  suggestOther: 'Suggest other fixes',
  thinking: 'Thinking of fixes...',
  aboutWhole: 'About the script as a whole: no single scene to change.',
  noScene: 'That scene is no longer in the script, or has no lines to change.',
  noFix:
    'The AI found no way to fix this by changing lines of this scene. It may need a change in the story or in another scene.',
  staleOnApply:
    'The scene changed since these fixes were suggested, so nothing was applied. Ask for fixes again.',
  applied: summary => `Applied: ${summary} You can undo this from the editor.`,
  fix: (n, summary) => `Fix ${n}: ${summary}`,
  removed: ': removed',
  accept: 'Accept this fix',
  show: 'Show in script',
  dismiss: 'Dismiss fixes',
};

const styles = StyleSheet.create({
  root: { gap: 8, marginTop: 8 },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  muted: { fontSize: 11, color: '#737373' },
  msg: { fontSize: 12, color: '#374151' },
  fix: {
    gap: 6,
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 6,
    padding: 8,
    backgroundColor: '#fafafa',
  },
  fixTitle: { fontSize: 12, fontWeight: '500', color: '#111827' },
  edit: {
    gap: 2,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#ffffff',
    borderRadius: 4,
    padding: 6,
  },
  editType: { fontSize: 10, textTransform: 'uppercase', color: '#737373' },
  del: {
    fontSize: 13,
    fontFamily: 'Courier',
    backgroundColor: '#fee2e2',
    color: '#991b1b',
    textDecorationLine: 'line-through',
  },
  fixBtns: { flexDirection: 'row', gap: 8 },
});

/**
 * Under a review note: "Suggest fixes" asks the AI for up to three ways to fix what the note describes, each shown
 * as before/after of the lines it changes, each with its own Accept (undoable). A `format` note also offers the
 * (non-AI) one-click formatting fix. Native mirror of the web `NoteFixes`.
 */
export function NoteFixes({
  host,
  note,
  sceneId,
  onJumpTo,
  onApplied,
  labels,
}: {
  host: ScriptEditorHost;
  note: AiNote;
  sceneId?: string;
  onJumpTo(id: string): void;
  onApplied?: () => void;
  labels?: Partial<NoteFixesLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const ai = useAiActions();
  const [ctx, setCtx] = useState<NoteFixContext | null>(null);
  const [fixes, setFixes] = useState<NoteFixSuggestion[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);

  if (note.severity === 'praise') return null;
  const hasScene = !!(note.anchors[0]?.sceneId ?? sceneId);

  const suggest = async () => {
    setMessage(null);
    setFixes(null);
    setAccepted(false);
    const next = noteFixContext(host, note, sceneId);
    if (!next) {
      setMessage(l.noScene);
      return;
    }
    setCtx(next);
    const out = await runSuggestNoteFix(ai, next.request);
    if (out.status !== 'ok') return;
    setFixes(out.result);
    if (out.result.length === 0) setMessage(l.noFix);
  };

  const accept = (fix: NoteFixSuggestion) => {
    if (!ctx) return;
    const r = applyFix(host, ctx, fix);
    if (r.applied === 0) {
      setMessage(l.staleOnApply);
      setFixes(null);
      return;
    }
    setFixes(null);
    setAccepted(true);
    setMessage(l.applied(fix.summary));
    if (r.firstId) onJumpTo(r.firstId);
    onApplied?.();
  };

  return (
    <View style={styles.root} testID='note-fixes'>
      <View style={styles.actions}>
        {hasScene ? (
          <AiRunButton
            label={fixes || accepted ? l.suggestOther : l.suggest}
            busyLabel={l.thinking}
            variant='secondary'
            busy={ai.busy}
            disabled={!ai.available}
            onPress={() => void suggest()}
            testID='note-suggest-fixes'
          />
        ) : null}
        {note.category === 'format' ? (
          <FixFormattingButton host={host} />
        ) : null}
        {!hasScene && note.category !== 'format' ? (
          <Text style={styles.muted}>{l.aboutWhole}</Text>
        ) : null}
      </View>
      <AiNotices ai={ai} showTestBanner={false} />
      {message ? (
        <Text
          style={styles.msg}
          testID='note-fix-message'
          accessibilityRole='text'
        >
          {message}
        </Text>
      ) : null}
      {fixes && ctx && fixes.length > 0
        ? fixes.map((fix, i) => (
            <View key={i} style={styles.fix} testID='note-fix'>
              <Text style={styles.fixTitle}>{l.fix(i + 1, fix.summary)}</Text>
              {fixEdits(ctx, fix).map(e => (
                <View key={e.id} style={styles.edit} testID='note-fix-edit'>
                  <Text style={styles.editType}>
                    {TYPE_LABEL[e.type]}
                    {e.after === null ? l.removed : ''}
                  </Text>
                  {e.after === null ? (
                    <Text style={styles.del}>{e.before}</Text>
                  ) : (
                    <>
                      <WordDiff
                        before={e.before}
                        after={e.after}
                        side='before'
                      />
                      <WordDiff
                        before={e.before}
                        after={e.after}
                        side='after'
                      />
                    </>
                  )}
                </View>
              ))}
              <View style={styles.fixBtns}>
                <AiRunButton
                  label={l.accept}
                  onPress={() => accept(fix)}
                  testID='note-fix-accept'
                />
                <AiRunButton
                  label={l.show}
                  variant='secondary'
                  onPress={() =>
                    onJumpTo(fixEdits(ctx, fix)[0]?.id ?? ctx.sceneId)
                  }
                  testID='note-fix-show'
                />
              </View>
            </View>
          ))
        : null}
      {fixes && fixes.length > 0 ? (
        <AiRunButton
          label={l.dismiss}
          variant='secondary'
          onPress={() => setFixes(null)}
          testID='note-fix-dismiss'
        />
      ) : null}
    </View>
  );
}
