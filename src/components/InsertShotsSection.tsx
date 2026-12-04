import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import {
  insertShotsIntoScene,
  shotsForScene,
} from '@sudobility/screenwriter_lib';
import { useModelTick } from '../hooks/useModelTick';
import { useAiActions } from '../hooks/useAiActions';
import { AiNotices } from './AiNotices';
import { AiRunButton } from './AiRunButton';
import { ChipSelect } from './ChipSelect';

/** Pre-localized copy for {@link InsertShotsSection}; defaults match the web wording. */
export interface InsertShotsLabels {
  heading: string;
  blurb: string;
  scopeLabel: string;
  scopeScene: string;
  scopeScript: string;
  runScene: string;
  runScript: string;
  working: string;
  noScene: string;
  sceneLabel: (heading: string) => string;
  existing: (n: number) => string;
  insertedScene: (n: number) => string;
  insertedScript: (shots: number, scenes: number) => string;
  failed: string;
}

const DEFAULT_LABELS: InsertShotsLabels = {
  heading: 'Break scene into shots',
  blurb:
    'Insert shooting-script SHOT headings — the camera setups that cover the action — which you can then storyboard.',
  scopeLabel: 'What to break down',
  scopeScene: 'Current scene',
  scopeScript: 'Every scene without shots',
  runScene: 'Break this scene into shots',
  runScript: 'Add shots across the script',
  working: 'Working…',
  noScene: 'Tap in the script to choose a scene.',
  sceneLabel: h => `Scene: ${h || '(untitled scene)'}`,
  existing: n =>
    ` — already has ${n} shot${n === 1 ? '' : 's'}; more will be added.`,
  insertedScene: n =>
    n > 0
      ? `Inserted ${n} shot${n === 1 ? '' : 's'}.`
      : 'No shots were inserted.',
  insertedScript: (shots, scenes) =>
    `Inserted ${shots} shot${shots === 1 ? '' : 's'} across ${scenes} scene${scenes === 1 ? '' : 's'} without shots.`,
  failed: 'Could not insert shots.',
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
  label: { fontSize: 12, color: '#737373' },
  scene: { fontSize: 13, color: '#111827' },
  sceneMuted: { fontSize: 12, color: '#737373' },
  progress: { fontSize: 12, color: '#737373' },
  result: { fontSize: 12, color: '#15803d' },
  error: { fontSize: 12, color: '#b91c1c' },
});

/**
 * AI action: break scenes into shooting-script SHOTs. Scope is the current scene or the whole script. Native mirror
 * of the web `InsertShotsSection`.
 */
export function InsertShotsSection({
  host,
  scene,
  onJumpTo,
  labels,
}: {
  host: ScriptEditorHost;
  scene: { id: string; heading: string } | null;
  onJumpTo?(sceneId: string): void;
  labels?: Partial<InsertShotsLabels>;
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

  const run = async () => {
    setError(null);
    setResult(null);
    setBusy(true);
    try {
      if (scope === 'scene') {
        if (!scene) return;
        const n = await insertShotsIntoScene(ai, host, scene.id);
        setResult(l.insertedScene(n));
        if (n > 0) onJumpTo?.(scene.id);
      } else {
        const scenes = host.model.scenes();
        const targets = scenes
          .filter(s => shotsForScene(host, String(s.id)).length === 0)
          .map(s => String(s.id));
        setProgress({ done: 0, total: targets.length });
        let total = 0;
        for (let i = 0; i < targets.length; i++) {
          total += await insertShotsIntoScene(ai, host, targets[i]!);
          setProgress({ done: i + 1, total: targets.length });
          if (!ai.available) break;
        }
        setResult(l.insertedScript(total, targets.length));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : l.failed);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const working = busy || ai.busy;
  const existing = scene ? shotsForScene(host, scene.id).length : 0;

  return (
    <View style={styles.root} testID='ai-insert-shots-section'>
      <Text style={styles.heading}>{l.heading}</Text>
      <Text style={styles.blurb}>{l.blurb}</Text>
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
        testID='ai-insert-shots-scope'
      />
      {scope === 'scene' ? (
        <Text style={scene ? styles.scene : styles.sceneMuted}>
          {scene ? l.sceneLabel(scene.heading) : l.noScene}
          {scene && existing > 0 ? (
            <Text style={styles.sceneMuted}>{l.existing(existing)}</Text>
          ) : null}
        </Text>
      ) : null}
      <AiRunButton
        label={scope === 'scene' ? l.runScene : l.runScript}
        busyLabel={l.working}
        busy={working}
        disabled={!ai.available || (scope === 'scene' && !scene)}
        onPress={() => void run()}
        testID='ai-insert-shots-run'
      />
      {progress ? (
        <Text
          style={styles.progress}
          testID='ai-insert-shots-progress'
        >{`${progress.done} / ${progress.total} scenes…`}</Text>
      ) : null}
      {result ? (
        <Text style={styles.result} testID='ai-insert-shots-result'>
          {result}
        </Text>
      ) : null}
      {error ? (
        <Text style={styles.error} accessibilityRole='alert'>
          {error}
        </Text>
      ) : null}
      <AiNotices ai={ai} showCredits showTestBanner={false} />
    </View>
  );
}
