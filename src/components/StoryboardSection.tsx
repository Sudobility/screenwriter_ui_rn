import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useScreenwriter } from '@sudobility/screenwriter_lib';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import {
  applyShotStoryboard,
  cameraNote,
  getShotStoryboard,
  readSceneForShots,
  runStoryboardFromShot,
  shotsForScene,
  type ShotView,
  type StoryboardScene,
} from '@sudobility/screenwriter_lib';
import { useAiActions } from '../hooks/useAiActions';
import { useModelTick } from '../hooks/useModelTick';
import { AiNotices } from './AiNotices';
import { AiRunButton } from './AiRunButton';

type ShotStatus = 'idle' | 'busy' | 'done' | 'error';

/** Pre-localized copy for {@link StoryboardSection}; defaults match the web wording. */
export interface StoryboardSectionLabels {
  heading: string;
  blurb: string;
  scene: string;
  noScene: string;
  needsShots: string;
  instructions: string;
  instructionsPlaceholder: string;
  shot: (n: number) => string;
  frames: (n: number) => string;
  drawn: string;
  failed: string;
  generate: string;
  again: string;
  generateAll: string;
  generateRemaining: string;
  generating: string;
  boarded: (n: number) => string;
  view: string;
  error: string;
}

const DEFAULT_LABELS: StoryboardSectionLabels = {
  heading: 'Generate storyboard',
  blurb:
    "Draw line-art storyboard frames for the current scene's shots. Each shot gets at least one frame, more when its camera moves.",
  scene: 'Scene:',
  noScene: '(click in the script to choose a scene)',
  needsShots:
    'This scene has no shots yet. Break it into SHOTs first with the “Break scene into shots” action, then come back to storyboard them.',
  instructions: 'Additional instructions (optional)',
  instructionsPlaceholder: 'Mood, framing notes, what to emphasise…',
  shot: n => `Shot ${n}`,
  frames: n => `${n} frame${n === 1 ? '' : 's'}`,
  drawn: 'drawn ✓',
  failed: 'failed',
  generate: 'Generate',
  again: 'Again',
  generateAll: 'Generate all shots',
  generateRemaining: 'Generate remaining',
  generating: 'Generating…',
  boarded: n => `Boarded ${n} shot${n === 1 ? '' : 's'}. `,
  view: 'View storyboards',
  error: "Could not generate that shot's storyboard.",
};

const styles = StyleSheet.create({
  root: { gap: 12 },
  heading: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    color: '#737373',
  },
  blurb: { fontSize: 12, color: '#525252' },
  scene: { fontSize: 13, color: '#374151' },
  sceneName: { fontWeight: '600', color: '#111827' },
  needs: {
    borderWidth: 1,
    borderColor: '#fde68a',
    backgroundColor: '#fffbeb',
    borderRadius: 6,
    padding: 8,
    fontSize: 12,
    color: '#92400e',
  },
  fieldLabel: { fontSize: 12, color: '#737373', marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 6,
    padding: 8,
    fontSize: 13,
    color: '#111827',
    minHeight: 48,
  },
  shotRow: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#ffffff',
    borderRadius: 6,
    padding: 8,
    gap: 4,
  },
  shotHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  shotNum: {
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
    color: '#9ca3af',
  },
  shotLabel: { flex: 1, fontSize: 12, color: '#374151' },
  frameCount: { fontSize: 10, color: '#9ca3af' },
  done: { fontSize: 10, fontWeight: '500', color: '#15803d' },
  errTag: { fontSize: 10, fontWeight: '500', color: '#b91c1c' },
  camera: { fontSize: 10, color: '#9ca3af' },
  viewDone: { fontSize: 12, color: '#15803d' },
  viewLink: {
    fontSize: 12,
    fontWeight: '500',
    color: '#15803d',
    textDecorationLine: 'underline',
  },
  error: { fontSize: 12, color: '#b91c1c' },
});

/**
 * The AI "Generate storyboard" options screen — native mirror of the web `StoryboardSection`. Storyboards are
 * per SHOT; the scene must have shots first. Each shot's frames are drawn through the lib flow + applied with
 * `applyShotStoryboard`. No image bytes are shown here (that's `StoryboardDetail`), so there is no byte seam.
 */
export function StoryboardSection({
  host,
  documentId,
  scene,
  onView,
  labels,
}: {
  host: ScriptEditorHost;
  documentId: string;
  scene: { id: string; heading: string } | null;
  onView?(sceneId: string): void;
  labels?: Partial<StoryboardSectionLabels>;
}) {
  useModelTick(host);
  const l = { ...DEFAULT_LABELS, ...labels };
  const sw = useScreenwriter();
  const ai = useAiActions();
  const [instructions, setInstructions] = useState('');
  const [status, setStatus] = useState<Record<string, ShotStatus>>({});
  const [error, setError] = useState<string | null>(null);
  const [runningAll, setRunningAll] = useState(false);

  const sceneId = scene?.id ?? null;
  const shots = sceneId ? shotsForScene(host, sceneId) : [];

  useEffect(() => {
    setStatus({});
    setError(null);
  }, [sceneId]);

  const anyBusy =
    ai.busy || runningAll || Object.values(status).some(s => s === 'busy');

  const boardShot = async (
    shot: ShotView,
    sceneCtx: StoryboardScene
  ): Promise<boolean> => {
    setStatus(cur => ({ ...cur, [shot.id]: 'busy' }));
    try {
      const out = await runStoryboardFromShot(
        ai,
        shot,
        sceneCtx,
        instructions.trim() || undefined
      );
      if (out.status !== 'ok') {
        setStatus(cur => ({ ...cur, [shot.id]: 'idle' }));
        return false;
      }
      await applyShotStoryboard(
        sw,
        host,
        documentId,
        shot.id,
        shot.label || `Shot ${shot.number}`,
        out.result,
        sceneCtx,
        instructions.trim() || undefined
      );
      setStatus(cur => ({ ...cur, [shot.id]: 'done' }));
      return true;
    } catch (e) {
      setStatus(cur => ({ ...cur, [shot.id]: 'error' }));
      setError(e instanceof Error ? e.message : l.error);
      return false;
    }
  };

  const sceneContext = (): StoryboardScene | null => {
    if (!sceneId) return null;
    const read = readSceneForShots(host, sceneId);
    return read
      ? { heading: read.heading || undefined, elements: read.elements }
      : null;
  };

  const generateOne = async (shot: ShotView) => {
    const ctx = sceneContext();
    if (!ctx) return;
    setError(null);
    await boardShot(shot, ctx);
  };

  const generateAll = async () => {
    const ctx = sceneContext();
    if (!ctx) return;
    setError(null);
    setRunningAll(true);
    try {
      for (const shot of shots) {
        if (status[shot.id] === 'done') continue;
        const ok = await boardShot(shot, ctx);
        if (!ok && !ai.available) break;
      }
    } finally {
      setRunningAll(false);
    }
  };

  const doneCount = Object.values(status).filter(s => s === 'done').length;
  const canView =
    !!onView &&
    sceneId &&
    (doneCount > 0 ||
      shots.some(s => (getShotStoryboard(host, s.id)?.images.length ?? 0) > 0));

  return (
    <View style={styles.root} testID='ai-storyboard-section'>
      <Text style={styles.heading}>{l.heading}</Text>
      <Text style={styles.blurb}>{l.blurb}</Text>
      <Text style={styles.scene} testID='ai-storyboard-scope'>
        {l.scene}{' '}
        {scene ? (
          <Text style={styles.sceneName}>
            {scene.heading || '(untitled scene)'}
          </Text>
        ) : (
          <Text>{l.noScene}</Text>
        )}
      </Text>

      {scene && shots.length === 0 ? (
        <Text style={styles.needs} testID='ai-storyboard-needs-shots'>
          {l.needsShots}
        </Text>
      ) : null}

      {shots.length > 0 ? (
        <>
          <View>
            <Text style={styles.fieldLabel}>{l.instructions}</Text>
            <TextInput
              style={styles.input}
              multiline
              value={instructions}
              onChangeText={setInstructions}
              placeholder={l.instructionsPlaceholder}
              editable={!anyBusy}
              testID='ai-storyboard-instructions'
            />
          </View>
          <View style={{ gap: 8 }} testID='ai-storyboard-shots'>
            {shots.map(shot => {
              const st = status[shot.id] ?? 'idle';
              const existing =
                getShotStoryboard(host, shot.id)?.images.length ?? 0;
              const cam = cameraNote(shot.camera);
              return (
                <View
                  key={shot.id}
                  style={styles.shotRow}
                  testID='ai-storyboard-shot'
                >
                  <View style={styles.shotHead}>
                    <Text style={styles.shotNum}>{l.shot(shot.number)}</Text>
                    <Text style={styles.shotLabel} numberOfLines={1}>
                      {shot.label || shot.description || '(shot)'}
                    </Text>
                    {existing > 0 && st !== 'done' ? (
                      <Text style={styles.frameCount}>
                        {l.frames(existing)}
                      </Text>
                    ) : null}
                    {st === 'done' ? (
                      <Text style={styles.done}>{l.drawn}</Text>
                    ) : null}
                    {st === 'error' ? (
                      <Text style={styles.errTag}>{l.failed}</Text>
                    ) : null}
                    <AiRunButton
                      label={
                        st === 'busy'
                          ? '…'
                          : existing > 0 || st === 'done'
                            ? l.again
                            : l.generate
                      }
                      variant='secondary'
                      busy={st === 'busy'}
                      disabled={anyBusy || !ai.available}
                      onPress={() => void generateOne(shot)}
                      testID='ai-storyboard-shot-generate'
                    />
                  </View>
                  {cam ? (
                    <Text style={styles.camera}>camera: {cam}</Text>
                  ) : null}
                </View>
              );
            })}
          </View>
          <AiRunButton
            label={
              runningAll
                ? l.generating
                : doneCount > 0
                  ? l.generateRemaining
                  : l.generateAll
            }
            busy={runningAll}
            disabled={anyBusy || !ai.available}
            onPress={() => void generateAll()}
            testID='ai-storyboard-generate-all'
          />
        </>
      ) : null}

      {canView ? (
        <Text style={styles.viewDone} testID='ai-storyboard-done'>
          {doneCount > 0 ? l.boarded(doneCount) : ''}
          <Text
            style={styles.viewLink}
            onPress={() => onView?.(sceneId!)}
            testID='ai-storyboard-view'
          >
            {l.view}
          </Text>
        </Text>
      ) : null}
      {error ? (
        <Text style={styles.error} testID='ai-storyboard-error'>
          {error}
        </Text>
      ) : null}
      <AiNotices ai={ai} showCredits showTestBanner={false} />
    </View>
  );
}
