import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useScreenwriter } from '@sudobility/screenwriter_lib';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import {
  deleteStoryboardImage,
  getShotStoryboard,
  removeStoryboard,
  shotsForScene,
} from '@sudobility/screenwriter_lib';
import { useModelTick } from '../hooks/useModelTick';
import { TrashIcon } from '../icons';

/** Pre-localized copy for {@link StoryboardDetail}; defaults match the web wording. */
export interface StoryboardDetailLabels {
  title: string;
  untitledScene: string;
  gone: string;
  noShots: string;
  noBoards: string;
  shot: (n: number, label?: string) => string;
  deleteShot: string;
  deleting: string;
  deleteFrame: string;
  loading: string;
  deleteShotError: string;
  deleteFrameError: string;
}

const DEFAULT_LABELS: StoryboardDetailLabels = {
  title: 'Storyboards',
  untitledScene: 'Untitled scene',
  gone: 'Scene no longer exists.',
  noShots:
    'This scene has no shots yet. Break it into SHOTs first (the AI “Break scene into shots” action or the script toolbar), then generate storyboards per shot.',
  noBoards:
    'No storyboards for this scene’s shots yet. Generate them from the AI “Generate storyboard” action or the script toolbar.',
  shot: (n, label) => `SHOT ${n}${label ? ` — ${label}` : ''}`,
  deleteShot: 'Delete',
  deleting: 'Deleting…',
  deleteFrame: 'Delete this frame',
  loading: 'Loading…',
  deleteShotError: 'Could not delete the storyboard.',
  deleteFrameError: 'Could not delete that frame.',
};

const styles = StyleSheet.create({
  root: { flex: 1, padding: 16 },
  inner: { gap: 24 },
  header: { gap: 2 },
  title: { fontSize: 20, fontWeight: '600', color: '#111827' },
  sceneLink: {
    fontSize: 13,
    color: '#6b7280',
    textDecorationLine: 'underline',
  },
  scene: { fontSize: 13, color: '#6b7280' },
  empty: { fontSize: 13, color: '#525252' },
  shotSection: { gap: 12 },
  shotHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e5e7eb',
    paddingBottom: 4,
  },
  shotTitle: { flex: 1, fontSize: 13, fontWeight: '600', color: '#374151' },
  delShotBtn: {
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  delShotText: { fontSize: 12, color: '#b91c1c' },
  framesGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  frameCell: { width: '50%', padding: 4 },
  frame: {
    position: 'relative',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 6,
    padding: 8,
    gap: 8,
  },
  frameImg: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 4,
    backgroundColor: '#ffffff',
  },
  framePlaceholder: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 4,
    backgroundColor: '#fafafa',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderText: { fontSize: 12, color: '#9ca3af' },
  frameDelete: {
    position: 'absolute',
    right: 12,
    top: 12,
    zIndex: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#d4d4d4',
    backgroundColor: 'rgba(255,255,255,0.9)',
    padding: 4,
  },
  caption: { fontSize: 12, color: '#525252' },
  error: { fontSize: 13, color: '#b91c1c' },
});

/**
 * One scene's storyboards, grouped by SHOT — native mirror of the web `StoryboardDetail`. Frame bytes are
 * fetched app-side via the injected `loadFrame(shotId,imageId)` (web used `sw.createProductionImages().image`
 * + `URL.createObjectURL`, neither available in RN); delete goes through the lib's storyboard commands.
 */
export function StoryboardDetail({
  host,
  documentId,
  sceneId,
  loadFrame,
  onDeleted,
  onJumpTo,
  labels,
}: {
  host: ScriptEditorHost;
  documentId: string;
  /** Kept for API parity with the web component (the scene is resolved from `host`). */
  projectId?: string;
  sceneId: string;
  /** App fetches storyboard frame bytes and returns a uri. */
  loadFrame(shotId: string, imageId: string): Promise<string>;
  onDeleted?(): void;
  onJumpTo?(sceneId: string): void;
  labels?: Partial<StoryboardDetailLabels>;
}) {
  useModelTick(host);
  const l = { ...DEFAULT_LABELS, ...labels };
  const sw = useScreenwriter();
  const scene = host.model.scenes().find(item => String(item.id) === sceneId);
  const shots = shotsForScene(host, sceneId);
  const boarded = shots.filter(
    s => (getShotStoryboard(host, s.id)?.images.length ?? 0) > 0
  );
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState('');

  const pairs = boarded.flatMap(s =>
    (getShotStoryboard(host, s.id)?.images ?? []).map(img => ({
      shotId: s.id,
      imageId: img.id,
    }))
  );
  const pairsKey = pairs.map(p => `${p.shotId}:${p.imageId}`).join(',');

  useEffect(() => {
    let active = true;
    void (async () => {
      const entries = await Promise.all(
        pairs.map(async ({ shotId, imageId }) => {
          const uri = await loadFrame(shotId, imageId).catch(() => null);
          return uri ? ([imageId, uri] as const) : null;
        })
      );
      if (active)
        setUrls(
          Object.fromEntries(
            entries.filter((e): e is readonly [string, string] => !!e)
          )
        );
    })().catch(() => undefined);
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, sceneId, pairsKey]);

  if (!scene) return <Text style={styles.empty}>{l.gone}</Text>;

  const removeShotBoard = async (shotId: string) => {
    setDeleting(`shot:${shotId}`);
    setError('');
    try {
      await removeStoryboard(sw, host, documentId, shotId);
      if (storyboardCount(host, sceneId) === 0) onDeleted?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l.deleteShotError);
    } finally {
      setDeleting(null);
    }
  };

  const removeOne = async (shotId: string, imageId: string) => {
    setDeleting(imageId);
    setError('');
    try {
      await deleteStoryboardImage(sw, host, documentId, shotId, imageId);
      if (storyboardCount(host, sceneId) === 0) onDeleted?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l.deleteFrameError);
    } finally {
      setDeleting(null);
    }
  };

  const header = (
    <View style={styles.header}>
      <Text style={styles.title} testID='storyboard-title'>
        {l.title}
      </Text>
      {onJumpTo ? (
        <Text
          style={styles.sceneLink}
          onPress={() => onJumpTo(sceneId)}
          testID='storyboard-goto-scene'
        >
          {scene.headingText || l.untitledScene}
        </Text>
      ) : (
        <Text style={styles.scene}>{scene.headingText || l.untitledScene}</Text>
      )}
    </View>
  );

  if (boarded.length === 0) {
    return (
      <View style={styles.root} testID='storyboard-detail'>
        <View style={styles.inner}>
          {header}
          <Text style={styles.empty}>
            {shots.length === 0 ? l.noShots : l.noBoards}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root} testID='storyboard-detail'>
      <View style={styles.inner}>
        {header}
        {boarded.map(shot => {
          const storyboard = getShotStoryboard(host, shot.id);
          if (!storyboard) return null;
          return (
            <View
              key={shot.id}
              style={styles.shotSection}
              testID='storyboard-shot'
            >
              <View style={styles.shotHead}>
                <Text style={styles.shotTitle}>
                  {l.shot(shot.number, shot.label || undefined)}
                </Text>
                <Pressable
                  disabled={!!deleting}
                  onPress={() => void removeShotBoard(shot.id)}
                  style={styles.delShotBtn}
                  accessibilityRole='button'
                  accessibilityLabel={l.deleteShot}
                  testID='storyboard-delete-shot'
                >
                  <Text style={styles.delShotText}>
                    {deleting === `shot:${shot.id}` ? l.deleting : l.deleteShot}
                  </Text>
                </Pressable>
              </View>
              <View style={styles.framesGrid}>
                {storyboard.images.map(image => (
                  <View key={image.id} style={styles.frameCell}>
                    <View style={styles.frame} testID='storyboard-frame'>
                      <Pressable
                        disabled={!!deleting}
                        onPress={() => void removeOne(shot.id, image.id)}
                        style={styles.frameDelete}
                        accessibilityRole='button'
                        accessibilityLabel={l.deleteFrame}
                        testID='storyboard-frame-delete'
                      >
                        <TrashIcon size={16} color='#6b7280' />
                      </Pressable>
                      {urls[image.id] ? (
                        <Image
                          source={{ uri: urls[image.id] }}
                          accessibilityLabel={image.description}
                          resizeMode='cover'
                          style={[
                            styles.frameImg,
                            deleting === image.id ? { opacity: 0.4 } : null,
                          ]}
                        />
                      ) : (
                        <View style={styles.framePlaceholder}>
                          <Text style={styles.placeholderText}>
                            {deleting === image.id ? l.deleting : l.loading}
                          </Text>
                        </View>
                      )}
                      <Text style={styles.caption}>{image.description}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          );
        })}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
    </View>
  );
}

function storyboardCount(host: ScriptEditorHost, sceneId: string): number {
  return shotsForScene(host, sceneId).filter(
    s => (getShotStoryboard(host, s.id)?.images.length ?? 0) > 0
  ).length;
}
