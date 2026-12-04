import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import type { NoteFixSuggestion } from '@sudobility/screenwriter_types';
import {
  applyFix,
  fixEdits,
  runTonePass,
  type NoteFixContext,
} from '@sudobility/screenwriter_lib';
import { useAiActions } from '../hooks/useAiActions';
import { AiNotices } from './AiNotices';
import { ChipSelect } from './ChipSelect';
import { AiRunButton } from './AiRunButton';

const TONES = [
  'darker',
  'lighter',
  'funnier',
  'more tense',
  'more romantic',
  'more formal',
  'more casual',
  'pulpier',
] as const;

/** Pre-localized copy for {@link ToneSection}; defaults match the web wording. */
export interface ToneSectionLabels {
  heading: string;
  blurb: string;
  run: string;
  apply: string;
  noScene: string;
  stale: string;
  applied: (n: number) => string;
  noChanges: string;
  cut: string;
}

const DEFAULT_LABELS: ToneSectionLabels = {
  heading: 'Tonal pass',
  blurb:
    'Rewrite the current scene toward a tone, keeping the plot. Review each change before applying.',
  run: 'Shift tone',
  apply: 'Apply',
  noScene: 'Put the caret in a scene with lines to retone first.',
  stale: 'The scene changed since — run the tone pass again.',
  applied: n => `Applied ${n} edit${n === 1 ? '' : 's'}.`,
  noChanges: 'No changes suggested for this scene.',
  cut: '(cut)',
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
  controls: { gap: 6 },
  applied: { fontSize: 12, color: '#737373' },
  result: {
    gap: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#ffffff',
    borderRadius: 6,
    padding: 8,
  },
  summary: { fontSize: 12, color: '#374151' },
  edit: {
    backgroundColor: '#fafafa',
    borderRadius: 4,
    padding: 4,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  before: {
    fontSize: 12,
    color: '#9ca3af',
    textDecorationLine: 'line-through',
  },
  arrow: { fontSize: 12, color: '#9ca3af', marginHorizontal: 4 },
  after: { fontSize: 12, color: '#111827' },
  empty: { fontSize: 12, color: '#737373' },
});

/**
 * Tonal pass: rewrite the current scene toward a chosen tone, keeping what happens. The AI returns per-element
 * edits, previewed before/after and applied as ordinary commands through the shared note-fix machinery (a line
 * edited since the AI saw it is never overwritten). Native mirror of the web `ToneSection`.
 */
export function ToneSection({
  host,
  sceneId,
  onJumpTo,
  labels,
}: {
  host: ScriptEditorHost;
  sceneId?: string;
  onJumpTo(sceneId: string): void;
  labels?: Partial<ToneSectionLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const ai = useAiActions();
  const [tone, setTone] = useState<string>(TONES[0]);
  const [state, setState] = useState<{
    ctx: NoteFixContext;
    result: NoteFixSuggestion;
  } | null>(null);
  const [applied, setApplied] = useState<string | null>(null);

  const run = async () => {
    setState(null);
    setApplied(null);
    const out = await runTonePass(ai, host, sceneId, tone);
    if (out.status === 'no-scene') {
      setApplied(l.noScene);
      return;
    }
    if (out.status === 'ok') setState({ ctx: out.ctx, result: out.result });
  };

  const apply = () => {
    if (!state) return;
    const r = applyFix(host, state.ctx, state.result);
    setState(null);
    if (r.applied === 0 && r.stale > 0) setApplied(l.stale);
    else {
      setApplied(l.applied(r.applied));
      if (r.firstId) onJumpTo(r.firstId);
    }
  };

  const edits = state ? fixEdits(state.ctx, state.result) : [];

  return (
    <View style={styles.root} testID='ai-tone-section'>
      <Text style={styles.heading}>{l.heading}</Text>
      <Text style={styles.blurb}>{l.blurb}</Text>
      <View style={styles.controls}>
        <ChipSelect
          options={TONES}
          value={tone}
          onChange={setTone}
          disabled={ai.busy}
          accessibilityLabel='Tone'
          testID='ai-tone-select'
        />
        <AiRunButton
          label={l.run}
          busy={ai.busy}
          disabled={!ai.available}
          onPress={() => void run()}
          testID='ai-tone-button'
        />
      </View>
      <AiNotices ai={ai} showTestBanner={false} />
      {applied ? (
        <Text style={styles.applied} testID='ai-tone-applied'>
          {applied}
        </Text>
      ) : null}
      {state ? (
        <View style={styles.result} testID='ai-tone-result'>
          <Text style={styles.summary}>{state.result.summary}</Text>
          {edits.length === 0 ? (
            <Text style={styles.empty}>{l.noChanges}</Text>
          ) : (
            edits.map(e => (
              <View key={e.id} style={styles.edit} testID='ai-tone-edit'>
                <Text style={styles.before}>{e.before}</Text>
                <Text style={styles.arrow}>→</Text>
                <Text style={styles.after}>
                  {e.after === null ? l.cut : e.after}
                </Text>
              </View>
            ))
          )}
          {edits.length > 0 ? (
            <AiRunButton
              label={l.apply}
              disabled={ai.busy}
              onPress={apply}
              testID='ai-tone-apply'
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
