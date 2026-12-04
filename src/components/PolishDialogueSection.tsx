import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { EntityView } from '@sudobility/writing_core';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import {
  applyLineEdits,
  dialogueOf,
  getOwnSkeleton,
  getStages,
  runPolishDialogue,
  scenesSpokenIn,
  skeletonForAi,
  stageLabel,
  type DialoguePolishProposal,
} from '@sudobility/screenwriter_lib';
import { useAiActions } from '../hooks/useAiActions';
import { AiNotices } from './AiNotices';
import { AiRunButton } from './AiRunButton';
import { ChipSelect } from './ChipSelect';
import { WordDiff } from './WordDiff';

const ALL = 'all';
type Intensity = 'light' | 'medium' | 'bold';

/** Pre-localized copy for {@link PolishDialogueSection}; defaults match the web wording. */
export interface PolishDialogueLabels {
  heading: string;
  blurb: (name: string) => string;
  scopeLabel: string;
  allScenes: string;
  stageLabelText: string;
  howMuch: string;
  light: string;
  medium: string;
  bold: string;
  run: (n: number) => string;
  polishing: string;
  noSkeleton: string;
  noDialogue: (name: string) => string;
  capped: (shown: number, total: number) => string;
  nothing: string;
  apply: (n: number) => string;
  discard: string;
  applied: (applied: number, stale: number) => string;
}

const DEFAULT_LABELS: PolishDialogueLabels = {
  heading: "Polish dialogue with this character's skeleton",
  blurb: name =>
    `Rewords ${name}'s lines to fit who they are. You review every change before it is applied.`,
  scopeLabel: 'Lines from',
  allScenes: 'All scenes',
  stageLabelText: 'Write as',
  howMuch: 'How much',
  light: 'Light',
  medium: 'Medium',
  bold: 'Bold',
  run: n => `Polish ${n} line${n === 1 ? '' : 's'}`,
  polishing: 'Polishing...',
  noSkeleton:
    'No skeleton filled in yet, so the AI has only the name to go on. Add details for better results.',
  noDialogue: name => `${name} has no dialogue in the script yet.`,
  capped: (shown, total) =>
    `Only the first ${shown} of ${total} lines are sent at once.`,
  nothing: 'The AI found nothing worth changing: these lines already fit.',
  apply: n => `Apply ${n} line${n === 1 ? '' : 's'}`,
  discard: 'Discard',
  applied: (applied, stale) =>
    `Applied ${applied} line${applied === 1 ? '' : 's'}.` +
    (stale > 0
      ? ` ${stale} skipped because the line changed since the AI saw it.`
      : '') +
    ' You can undo this from the editor.',
};

const styles = StyleSheet.create({
  root: { gap: 8 },
  heading: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    color: '#737373',
  },
  blurb: { fontSize: 12, color: '#737373' },
  label: { fontSize: 12, color: '#737373' },
  warn: { fontSize: 12, color: '#92400e' },
  muted: { fontSize: 12, color: '#737373' },
  note: { fontSize: 12, color: '#374151' },
  proposals: { gap: 8 },
  proposal: {
    gap: 4,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#ffffff',
    borderRadius: 6,
    padding: 8,
  },
  tickRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#9ca3af',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: '#171717', borderColor: '#171717' },
  checkMark: { color: '#ffffff', fontSize: 12, lineHeight: 14 },
  sceneHeading: { fontSize: 12, color: '#737373' },
  btns: { flexDirection: 'row', gap: 8 },
});

function Checkbox({
  checked,
  onToggle,
  label,
}: {
  checked: boolean;
  onToggle(): void;
  label: string;
}) {
  return (
    <Pressable
      accessibilityRole='checkbox'
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={onToggle}
      style={[styles.checkbox, checked ? styles.checkboxOn : null]}
    >
      {checked ? <Text style={styles.checkMark}>✓</Text> : null}
    </Pressable>
  );
}

/**
 * "Polish dialogue" for one character: their lines (or those in one scene) are reworded to fit their personality.
 * Nothing changes until the writer applies the lines they want, one by one, as a before/after diff. Native mirror
 * of the web `PolishDialogueSection`.
 */
export function PolishDialogueSection({
  host,
  entity,
  labels,
}: {
  host: ScriptEditorHost;
  entity: EntityView;
  labels?: Partial<PolishDialogueLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const ai = useAiActions();
  const stages = getStages(entity);
  const scenes = scenesSpokenIn(host, entity);
  const [scope, setScope] = useState(ALL);
  const [stageId, setStageId] = useState<string>('');
  const [intensity, setIntensity] = useState<Intensity>('medium');
  const [proposals, setProposals] = useState<DialoguePolishProposal[] | null>(
    null
  );
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const [note, setNote] = useState<string | null>(null);

  const lines = dialogueOf(host, entity, scope === ALL ? undefined : scope);
  const usable = lines.slice(0, 100);
  const stage = stages.find(s => s.id === (stageId || stages[0]?.id));
  const skeleton = skeletonForAi(
    stages.length > 0 ? (stage?.skeleton ?? {}) : getOwnSkeleton(entity)
  );
  const hasSkeleton =
    skeleton.age !== 'unspecified' || Object.keys(skeleton).length > 1;

  const polish = async () => {
    setNote(null);
    setProposals(null);
    const out = await runPolishDialogue(
      ai,
      entity.name,
      skeleton,
      usable,
      intensity
    );
    if (out.status !== 'ok') return;
    setProposals(out.result);
    setUnticked(new Set());
    if (out.result.length === 0) setNote(l.nothing);
  };

  const chosen = (proposals ?? []).filter(p => !unticked.has(p.line.id));
  const apply = () => {
    const r = applyLineEdits(
      host,
      chosen.map(p => ({ id: p.line.id, before: p.line.text, after: p.after }))
    );
    setNote(l.applied(r.applied.length, r.stale.length));
    setProposals(null);
  };

  const toggle = (id: string) =>
    setUnticked(u => {
      const n = new Set(u);
      if (!n.delete(id)) n.add(id);
      return n;
    });

  return (
    <View style={styles.root} testID='polish-dialogue'>
      <Text style={styles.heading}>{l.heading}</Text>
      <Text style={styles.blurb}>{l.blurb(entity.name)}</Text>

      {scenes.length > 1 ? (
        <>
          <Text style={styles.label}>{l.scopeLabel}</Text>
          <ChipSelect
            options={[
              { value: ALL, label: l.allScenes },
              ...scenes.map(s => ({
                value: s.id,
                label: s.heading || '(untitled scene)',
              })),
            ]}
            value={scope}
            onChange={setScope}
            testID='polish-scope'
          />
        </>
      ) : null}
      {stages.length > 0 ? (
        <>
          <Text style={styles.label}>{l.stageLabelText}</Text>
          <ChipSelect
            options={stages.map(s => ({
              value: s.id,
              label: `Age ${stageLabel(s)}`,
            }))}
            value={stageId || stages[0]!.id}
            onChange={setStageId}
            testID='polish-stage'
          />
        </>
      ) : null}
      <Text style={styles.label}>{l.howMuch}</Text>
      <ChipSelect
        options={[
          { value: 'light', label: l.light },
          { value: 'medium', label: l.medium },
          { value: 'bold', label: l.bold },
        ]}
        value={intensity}
        onChange={v => setIntensity(v as Intensity)}
        testID='polish-intensity'
      />
      <AiRunButton
        label={l.run(usable.length)}
        busyLabel={l.polishing}
        busy={ai.busy}
        disabled={usable.length === 0 || !ai.available}
        onPress={() => void polish()}
        testID='polish-dialogue-run'
      />

      {!hasSkeleton ? <Text style={styles.warn}>{l.noSkeleton}</Text> : null}
      {usable.length === 0 ? (
        <Text style={styles.muted}>{l.noDialogue(entity.name)}</Text>
      ) : null}
      {lines.length > usable.length ? (
        <Text style={styles.muted}>
          {l.capped(usable.length, lines.length)}
        </Text>
      ) : null}

      <AiNotices ai={ai} showCredits />
      {note ? (
        <Text style={styles.note} testID='polish-note' accessibilityRole='text'>
          {note}
        </Text>
      ) : null}

      {proposals && proposals.length > 0 ? (
        <View style={styles.proposals} testID='polish-proposals'>
          {proposals.map(p => (
            <View
              key={p.line.id}
              style={styles.proposal}
              testID='polish-proposal'
            >
              <View style={styles.tickRow}>
                <Checkbox
                  checked={!unticked.has(p.line.id)}
                  onToggle={() => toggle(p.line.id)}
                  label='Apply this line'
                />
                <Text style={styles.sceneHeading}>{p.line.sceneHeading}</Text>
              </View>
              <WordDiff before={p.line.text} after={p.after} side='before' />
              <WordDiff before={p.line.text} after={p.after} side='after' />
            </View>
          ))}
          <View style={styles.btns}>
            <AiRunButton
              label={l.apply(chosen.length)}
              disabled={chosen.length === 0}
              onPress={apply}
              testID='polish-apply'
            />
            <AiRunButton
              label={l.discard}
              variant='secondary'
              onPress={() => setProposals(null)}
              testID='polish-discard'
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}
