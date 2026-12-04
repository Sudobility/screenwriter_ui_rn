import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { ScriptElement } from '@sudobility/screenwriter_types';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import {
  getOwnSkeleton,
  getStages,
  readScene,
  replaceSceneBody,
  runPolishScene,
  skeletonForAi,
  speakersIn,
  stageLabel,
} from '@sudobility/screenwriter_lib';
import { useModelTick } from '../hooks/useModelTick';
import { useAiActions } from '../hooks/useAiActions';
import { AiNotices } from './AiNotices';
import { AiRunButton } from './AiRunButton';
import { ChipSelect } from './ChipSelect';

type Intensity = 'light' | 'medium' | 'bold';

const ELEMENT_STYLE: Record<ScriptElement['type'], object> = {
  action: {},
  character: { fontWeight: '600', paddingLeft: 32, paddingTop: 4 },
  dialogue: { paddingLeft: 16 },
  parenthetical: { paddingLeft: 24, fontStyle: 'italic' },
  transition: { textAlign: 'right' },
};

/** Pre-localized copy for {@link PolishSceneSection}; defaults match the web wording. */
export interface PolishSceneLabels {
  heading: string;
  blurb: string;
  scope: string;
  currentScene: string;
  noScene: string;
  howMuch: string;
  light: string;
  medium: string;
  bold: string;
  run: string;
  polishing: string;
  unsupported: string;
  noSpeaker: string;
  noSkeleton: string;
  before: string;
  after: string;
  replace: string;
  discard: string;
  replaced: string;
  stale: string;
}

const DEFAULT_LABELS: PolishSceneLabels = {
  heading: 'Polish scene with characters',
  blurb:
    "Rewrites the current scene's dialogue and action to fit each speaking character's skeleton. You compare before and after, then replace or discard.",
  scope: 'Scope: Current scene',
  currentScene: 'Current scene',
  noScene: 'Tap in the script to choose a scene.',
  howMuch: 'How much',
  light: 'Light',
  medium: 'Medium',
  bold: 'Bold',
  run: 'Polish scene',
  polishing: 'Polishing...',
  unsupported:
    'This scene has notes or other elements the AI cannot carry, so replacing it would lose them. Move them out first.',
  noSpeaker: 'No character speaks in this scene yet.',
  noSkeleton: 'no skeleton yet',
  before: 'Before',
  after: 'After',
  replace: 'Replace scene',
  discard: 'Discard',
  replaced: 'Scene replaced. You can undo this from the editor.',
  stale:
    'The scene changed since the AI saw it, so nothing was replaced. Polish it again.',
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
  scope: { fontSize: 13, color: '#111827' },
  muted: { fontSize: 12, color: '#737373' },
  warn: { fontSize: 12, color: '#92400e' },
  charRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  charName: { fontSize: 12, fontWeight: '500', color: '#111827' },
  label: { fontSize: 12, color: '#737373' },
  note: { fontSize: 12, color: '#374151' },
  blockLabel: { fontSize: 10, textTransform: 'uppercase', color: '#737373' },
  block: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 6,
    padding: 8,
    backgroundColor: '#ffffff',
  },
  blockAfter: { borderColor: '#86efac' },
  element: { fontSize: 12, color: '#262626' },
  btns: { flexDirection: 'row', gap: 8 },
});

function ElementList({
  elements,
  testID,
}: {
  elements: ScriptElement[];
  testID: string;
}) {
  return (
    <View testID={testID}>
      {elements.map((e, i) => (
        <Text key={i} style={[styles.element, ELEMENT_STYLE[e.type]]}>
          {e.text}
        </Text>
      ))}
    </View>
  );
}

interface Proposal {
  before: ScriptElement[];
  after: ScriptElement[];
  sceneId: string;
}

/**
 * "Polish scene with the characters' skeletons": the current scene is rewritten (dialogue + action) to fit each
 * speaking character's personality; the writer sees before/after and replaces or discards. Native mirror of the
 * web `PolishSceneSection`.
 */
export function PolishSceneSection({
  host,
  scene,
  labels,
}: {
  host: ScriptEditorHost;
  scene: { id: string; heading: string } | null;
  labels?: Partial<PolishSceneLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  useModelTick(host);
  const ai = useAiActions();
  const [intensity, setIntensity] = useState<Intensity>('medium');
  const [stagePick, setStagePick] = useState<Record<string, string>>({});
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const read = scene ? readScene(host, scene.id) : null;
  const speakers = useMemo(
    () => (scene ? speakersIn(host, scene.id) : []),
    // read?.elements.length ticks when the scene's elements change (speakers read via host).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [host, scene, read?.elements.length]
  );

  const characters = speakers.map(e => {
    const stages = getStages(e);
    const stage = stages.find(s => s.id === (stagePick[e.id] ?? stages[0]?.id));
    const skeleton = skeletonForAi(
      stages.length > 0 ? (stage?.skeleton ?? {}) : getOwnSkeleton(e)
    );
    return {
      entity: e,
      stages,
      skeleton,
      known: skeleton.age !== 'unspecified' || Object.keys(skeleton).length > 1,
    };
  });
  const blocked =
    !scene ||
    !read ||
    read.elements.length === 0 ||
    read.unsupported > 0 ||
    characters.length === 0;

  const polish = async () => {
    if (!scene || !read) return;
    setNote(null);
    setProposal(null);
    const out = await runPolishScene(
      ai,
      read,
      characters.map(c => ({ name: c.entity.name, skeleton: c.skeleton })),
      intensity
    );
    if (out.status === 'ok')
      setProposal({
        before: read.elements,
        after: out.result,
        sceneId: scene.id,
      });
  };

  const replace = () => {
    if (!proposal) return;
    const ok = replaceSceneBody(
      host,
      proposal.sceneId,
      proposal.after,
      proposal.before
    );
    setNote(ok ? l.replaced : l.stale);
    setProposal(null);
  };

  return (
    <View style={styles.root} testID='ai-polish-scene-section'>
      <Text style={styles.heading}>{l.heading}</Text>
      <Text style={styles.blurb}>{l.blurb}</Text>
      <Text style={styles.scope} testID='ai-polish-scene-scope'>
        {scene
          ? `${l.scope}: ${scene.heading || '(untitled scene)'}`
          : l.noScene}
      </Text>

      {scene && characters.length > 0 ? (
        <View testID='ai-scene-characters'>
          {characters.map(c => (
            <View key={c.entity.id} style={styles.charRow}>
              <Text style={styles.charName}>{c.entity.name}</Text>
              {c.stages.length > 0 ? (
                <ChipSelect
                  options={c.stages.map(s => ({
                    value: s.id,
                    label: `Age ${stageLabel(s)}`,
                  }))}
                  value={stagePick[c.entity.id] ?? c.stages[0]!.id}
                  onChange={v =>
                    setStagePick(p => ({ ...p, [c.entity.id]: v }))
                  }
                  accessibilityLabel={`${c.entity.name} age`}
                />
              ) : null}
              {!c.known ? (
                <Text style={styles.warn}>{l.noSkeleton}</Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
      {scene && read && read.unsupported > 0 ? (
        <Text style={styles.warn} testID='ai-scene-unsupported'>
          {l.unsupported}
        </Text>
      ) : null}
      {scene && characters.length === 0 ? (
        <Text style={styles.muted}>{l.noSpeaker}</Text>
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
        accessibilityLabel='Scene polish intensity'
      />
      <AiRunButton
        label={l.run}
        busyLabel={l.polishing}
        busy={ai.busy}
        disabled={blocked || !ai.available}
        onPress={() => void polish()}
        testID='ai-polish-scene-button'
      />
      <AiNotices ai={ai} showCredits showTestBanner={false} />
      {note ? (
        <Text
          style={styles.note}
          testID='ai-polish-scene-note'
          accessibilityRole='text'
        >
          {note}
        </Text>
      ) : null}

      {proposal ? (
        <View style={{ gap: 8 }} testID='ai-scene-proposal'>
          <Text style={styles.blockLabel}>{l.before}</Text>
          <View style={styles.block}>
            <ElementList elements={proposal.before} testID='ai-scene-before' />
          </View>
          <Text style={styles.blockLabel}>{l.after}</Text>
          <View style={[styles.block, styles.blockAfter]}>
            <ElementList elements={proposal.after} testID='ai-scene-after' />
          </View>
          <View style={styles.btns}>
            <AiRunButton
              label={l.replace}
              onPress={replace}
              testID='ai-scene-replace'
            />
            <AiRunButton
              label={l.discard}
              variant='secondary'
              onPress={() => setProposal(null)}
              testID='ai-scene-discard'
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}
