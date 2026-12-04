import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import { assignBeatToScene, beatsList } from '@sudobility/screenwriter_lib';
import { useModelTick } from '../hooks/useModelTick';
import { useAiActions } from '../hooks/useAiActions';
import { AiNotices } from './AiNotices';
import { AiRunButton } from './AiRunButton';
import { ChipSelect } from './ChipSelect';

/** Pre-localized copy for {@link AssignBeatSection}; defaults match the web wording. */
export interface AssignBeatLabels {
  heading: string;
  blurb: string;
  noBeats: string;
  available: (n: number) => string;
  scopeLabel: string;
  scopeScene: string;
  scopeScript: string;
  runScene: string;
  runScript: string;
  assigning: string;
  noScene: string;
  sceneLabel: (heading: string) => string;
  assignedOne: (title: string) => string;
  noFit: string;
  assignedMany: (assigned: number, total: number) => string;
  failed: string;
}

const DEFAULT_LABELS: AssignBeatLabels = {
  heading: 'Assign scenes to beats',
  blurb:
    'Let the AI assign each scene to the beat it best serves. A scene belongs to one beat.',
  noBeats:
    'No beats yet. Open the Beats page and add beats first, from a template or your own.',
  available: n => `${n} beat${n === 1 ? '' : 's'} available.`,
  scopeLabel: 'What to assign',
  scopeScene: 'Current scene',
  scopeScript: 'Every scene in the script',
  runScene: 'Assign this scene',
  runScript: 'Assign all scenes',
  assigning: 'Assigning…',
  noScene: 'Tap in the script to choose a scene.',
  sceneLabel: h => `Scene: ${h || '(untitled scene)'}`,
  assignedOne: t => `Assigned to “${t}”.`,
  noFit: 'No beat fit this scene.',
  assignedMany: (a, t) => `Assigned ${a} of ${t} scenes to beats.`,
  failed: 'Could not assign beats.',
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
  warn: {
    fontSize: 12,
    color: '#92400e',
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 6,
    padding: 8,
  },
  label: { fontSize: 12, color: '#737373' },
  scene: { fontSize: 13, color: '#111827' },
  sceneMuted: { fontSize: 12, color: '#737373' },
  progress: { fontSize: 12, color: '#737373' },
  result: { fontSize: 12, color: '#15803d' },
  error: { fontSize: 12, color: '#b91c1c' },
});

/**
 * AI action: assign scenes to beats. Needs beats to exist (created on the Beats page) and the script to have
 * scenes. Native mirror of the web `AssignBeatSection`.
 */
export function AssignBeatSection({
  host,
  scene,
  labels,
}: {
  host: ScriptEditorHost;
  scene: { id: string; heading: string } | null;
  labels?: Partial<AssignBeatLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  useModelTick(host);
  const ai = useAiActions();
  const [scope, setScope] = useState<'scene' | 'script'>('scene');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const beats = beatsList(host);

  const run = async () => {
    setError(null);
    setResult(null);
    setBusy(true);
    try {
      if (scope === 'scene') {
        if (!scene) return;
        const ok = await assignBeatToScene(ai, host, scene.id);
        if (ok) {
          const b = host.model.scene(scene.id as never)?.beatId;
          const match = b ? beats.find(x => x.id === String(b)) : null;
          setResult(match ? l.assignedOne(match.title) : l.noFit);
        }
      } else {
        const scenes = host.model.scenes().map(s => String(s.id));
        setProgress({ done: 0, total: scenes.length });
        let assigned = 0;
        for (let i = 0; i < scenes.length; i++) {
          const ok = await assignBeatToScene(ai, host, scenes[i]!);
          if (ok) assigned++;
          setProgress({ done: i + 1, total: scenes.length });
          if (!ai.available) break;
        }
        setResult(l.assignedMany(assigned, scenes.length));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : l.failed);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const working = busy || ai.busy;

  return (
    <View style={styles.root} testID='ai-assign-beat-section'>
      <Text style={styles.heading}>{l.heading}</Text>
      <Text style={styles.blurb}>{l.blurb}</Text>
      {beats.length === 0 ? (
        <Text style={styles.warn} testID='ai-assign-beat-no-beats'>
          {l.noBeats}
        </Text>
      ) : (
        <>
          <Text style={styles.label}>{l.available(beats.length)}</Text>
          <Text style={styles.label}>{l.scopeLabel}</Text>
          <ChipSelect
            options={[
              { value: 'scene', label: l.scopeScene },
              { value: 'script', label: l.scopeScript },
            ]}
            value={scope}
            onChange={v => setScope(v as 'scene' | 'script')}
            disabled={working}
            accessibilityLabel={l.scopeLabel}
            testID='ai-assign-beat-scope'
          />
          {scope === 'scene' ? (
            <Text style={scene ? styles.scene : styles.sceneMuted}>
              {scene ? l.sceneLabel(scene.heading) : l.noScene}
            </Text>
          ) : null}
          <AiRunButton
            label={scope === 'scene' ? l.runScene : l.runScript}
            busyLabel={l.assigning}
            busy={working}
            disabled={!ai.available || (scope === 'scene' && !scene)}
            onPress={() => void run()}
            testID='ai-assign-beat-run'
          />
          {progress ? (
            <Text
              style={styles.progress}
              testID='ai-assign-beat-progress'
            >{`${progress.done} / ${progress.total} scenes…`}</Text>
          ) : null}
          {result ? (
            <Text style={styles.result} testID='ai-assign-beat-result'>
              {result}
            </Text>
          ) : null}
        </>
      )}
      {error ? (
        <Text style={styles.error} accessibilityRole='alert'>
          {error}
        </Text>
      ) : null}
      <AiNotices ai={ai} showCredits showTestBanner={false} />
    </View>
  );
}
