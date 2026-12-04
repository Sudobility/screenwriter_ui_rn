import { useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  useCountGeneratedImages,
  useProject,
  useUpdateProject,
  useVisualStyles,
} from '@sudobility/screenwriter_client';
import { useScreenwriter } from '@sudobility/screenwriter_lib';

type Step = 'settings' | 'groups' | 'styles';

/** Resolve a (possibly relative) sample image URL against the API base, like the web `new URL(url, apiBase)`. */
function resolveUrl(url: string, apiBaseUrl: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  return `${apiBaseUrl.replace(/\/$/, '')}/${url.replace(/^\//, '')}`;
}

const styles = StyleSheet.create({
  root: { gap: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  back: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  backText: { fontSize: 13, color: '#111827' },
  title: { fontSize: 20, fontWeight: '600', color: '#111827' },
  error: { fontSize: 13, color: '#b91c1c' },
  blurb: { fontSize: 13, color: '#525252' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 10,
    padding: 16,
    backgroundColor: '#ffffff',
  },
  rowTitle: { fontSize: 14, fontWeight: '600', color: '#111827' },
  rowSub: { fontSize: 13, color: '#525252' },
  chevron: { fontSize: 18, color: '#9ca3af' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  tileWrap: { width: '50%', padding: 6 },
  tile: {
    borderWidth: 2,
    borderColor: '#e5e7eb',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#ffffff',
  },
  tileSelected: { borderColor: '#2563eb' },
  tileImg: { width: '100%', aspectRatio: 0.8 },
  tileMeta: { padding: 8 },
  tileName: { fontSize: 13, fontWeight: '600', color: '#111827' },
  tileDesc: { fontSize: 11, color: '#525252' },
  tileSel: { fontSize: 11, fontWeight: '600', color: '#1d4ed8', marginTop: 2 },
  clear: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  clearText: { fontSize: 13, color: '#111827' },
});

/**
 * Choose the project's visual style (character/location/prop/storyboard image look). Native mirror of the web
 * `ProjectStyleSettings` (post-A6: client hooks `useVisualStyles`/`useUpdateProject`/`useCountGeneratedImages`, no
 * raw fetch). `window.confirm` becomes an injected `confirm`; sample images load via RN `Image` from `apiBaseUrl`.
 */
export function ProjectStyleSettings({
  projectId,
  onClose,
  apiBaseUrl,
  confirm,
}: {
  projectId: string;
  onClose(): void;
  apiBaseUrl: string;
  /** Replaces the web `window.confirm` (RN has none): the app shows a native confirm dialog. */
  confirm: (message: string) => Promise<boolean>;
}) {
  const sw = useScreenwriter();
  const project = useProject(projectId);
  const stylesQuery = useVisualStyles();
  const updateProject = useUpdateProject(projectId);
  const countGeneratedImages = useCountGeneratedImages();
  const groups = stylesQuery.data?.groups ?? [];
  const [step, setStep] = useState<Step>('settings');
  const [groupId, setGroupId] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState('');
  const loading = stylesQuery.isLoading;
  const displayedError =
    error || (stylesQuery.isError ? 'Could not load visual styles.' : '');
  const selectedStyleId =
    (
      project.data as
        (typeof project.data & { visualStyleId?: string | null }) | undefined
    )?.visualStyleId ?? null;
  const group = groups.find(item => item.id === groupId);
  const selectedStyle = groups
    .flatMap(item => item.styles)
    .find(item => item.id === selectedStyleId);
  const canEdit = ['owner', 'manager'].includes(project.data?.role ?? '');

  async function chooseStyle(styleId: string | null) {
    if (!canEdit || saving !== null) return;
    if (styleId === selectedStyleId) return;
    setSaving(styleId ?? 'none');
    setError('');
    try {
      const { count } = await countGeneratedImages(projectId);
      const ok = await confirm(
        `Changing the project image style will permanently delete ${count} generated image${count === 1 ? '' : 's'} from this project, including character, location, prop, storyboard, wardrobe, makeup, vehicle, and set dressing images. Continue?`
      );
      if (!ok) return;
      await updateProject.mutateAsync({
        visualStyleId: styleId,
        confirmDeleteGeneratedImages: true,
      });
      await project.refetch();
      await sw.stores.projects.getState().load();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not save visual style.'
      );
    } finally {
      setSaving(null);
    }
  }

  const headerTitle =
    step === 'settings'
      ? 'Project settings'
      : step === 'groups'
        ? 'Choose Style'
        : (group?.name ?? 'Styles');

  return (
    <ScrollView contentContainerStyle={styles.root}>
      <View style={styles.header}>
        <Pressable
          style={styles.back}
          onPress={() => {
            if (step === 'styles') setStep('groups');
            else if (step === 'groups') setStep('settings');
            else onClose();
          }}
        >
          <Text style={styles.backText}>Back</Text>
        </Pressable>
        <Text style={styles.title}>{headerTitle}</Text>
      </View>
      {displayedError ? (
        <Text style={styles.error}>{displayedError}</Text>
      ) : null}

      {step === 'settings' ? (
        <View style={{ gap: 12 }}>
          <Pressable style={styles.row} onPress={() => setStep('groups')}>
            <View>
              <Text style={styles.rowTitle}>Choose Style</Text>
              <Text style={styles.rowSub}>
                Select the visual look for this project.
              </Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
          <Text style={styles.rowSub}>
            Current style: {selectedStyle?.name ?? 'Undefined'}
          </Text>
        </View>
      ) : null}

      {step === 'groups' ? (
        <View style={{ gap: 12 }}>
          <Text style={styles.blurb}>
            Choose a style group, then select an image.
          </Text>
          {loading ? <Text style={styles.rowSub}>Loading styles…</Text> : null}
          {groups.map(item => (
            <Pressable
              key={item.id}
              style={styles.row}
              onPress={() => {
                setGroupId(item.id);
                setStep('styles');
              }}
            >
              <View>
                <Text style={styles.rowTitle}>{item.name}</Text>
                <Text style={styles.rowSub}>{item.styles.length} styles</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {step === 'styles' && group ? (
        <View style={{ gap: 16 }}>
          <Text style={styles.blurb}>
            Choose the image that fits this project. Your choice saves
            immediately.
          </Text>
          {!canEdit ? (
            <Text style={styles.rowSub}>
              You need project edit access to change the style.
            </Text>
          ) : null}
          <View style={styles.grid}>
            {group.styles.map(style => {
              const selected = selectedStyleId === style.id;
              return (
                <View key={style.id} style={styles.tileWrap}>
                  <Pressable
                    accessibilityState={{ selected }}
                    disabled={!canEdit || saving !== null}
                    onPress={() => void chooseStyle(style.id)}
                    style={[styles.tile, selected ? styles.tileSelected : null]}
                  >
                    <Image
                      source={{
                        uri: resolveUrl(style.sampleImageUrl, apiBaseUrl),
                      }}
                      style={styles.tileImg}
                      resizeMode='cover'
                      accessibilityLabel={`${style.name} sample`}
                    />
                    <View style={styles.tileMeta}>
                      <Text style={styles.tileName}>{style.name}</Text>
                      <Text style={styles.tileDesc}>{style.description}</Text>
                      {selected ? (
                        <Text style={styles.tileSel}>Selected</Text>
                      ) : null}
                    </View>
                  </Pressable>
                </View>
              );
            })}
          </View>
          {selectedStyleId && canEdit ? (
            <Pressable
              style={styles.clear}
              disabled={saving !== null}
              onPress={() => void chooseStyle(null)}
            >
              <Text style={styles.clearText}>Clear style</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </ScrollView>
  );
}
