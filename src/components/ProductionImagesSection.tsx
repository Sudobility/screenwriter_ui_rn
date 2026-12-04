import { useEffect, useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useProject } from '@sudobility/screenwriter_client';
import { useScreenwriter } from '@sudobility/screenwriter_lib';
import type {
  ProductionImageKind,
  ProductionImageRecord,
} from '@sudobility/screenwriter_types';
import { ChipSelect } from './ChipSelect';
import { ImageUploadButton } from './ImageUploadButton';

export type ProductionKind = ProductionImageKind;
export type ProductionImage = ProductionImageRecord;

/** Pre-localized copy for {@link ProductionImagesSection}; defaults match the web wording. */
export interface ProductionImagesLabels {
  titles: Record<ProductionKind, string>;
  chooseStyle: string;
  character: string;
  chooseCharacter: string;
  describe: string;
  describePlaceholder: string;
  create: string;
  working: string;
  upload: string;
  deleteImage: string;
  loadError: string;
  generateError: string;
  deleteError: string;
}

const DEFAULT_TITLES: Record<ProductionKind, string> = {
  storyboard: 'Storyboard frames',
  wardrobe: 'Wardrobe designs',
  makeupHair: 'Makeup and hair designs',
  vehicle: 'Vehicle designs',
  setDressing: 'Set dressing designs',
};

const DEFAULT_LABELS: ProductionImagesLabels = {
  titles: DEFAULT_TITLES,
  chooseStyle: 'Choose a project image style before generating images.',
  character: 'Character',
  chooseCharacter: 'Choose a character',
  describe: 'Describe the image',
  describePlaceholder: 'Appearance, colors, materials, mood, and details',
  create: 'Create image',
  working: 'Working…',
  upload: 'Upload an image',
  deleteImage: 'Delete image',
  loadError: 'Could not load images.',
  generateError: 'Could not generate image.',
  deleteError: 'Could not delete image.',
};

const styles = StyleSheet.create({
  root: {
    gap: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    padding: 16,
  },
  title: { fontSize: 15, fontWeight: '600', color: '#111827' },
  styleLink: {
    fontSize: 13,
    color: '#b45309',
    textDecorationLine: 'underline',
    fontWeight: '500',
  },
  fieldLabel: { fontSize: 13, color: '#374151', marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 6,
    padding: 8,
    fontSize: 13,
    color: '#111827',
    minHeight: 64,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  createBtn: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  createBtnDisabled: { opacity: 0.4 },
  createText: { fontSize: 13, color: '#111827' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '50%', padding: 4 },
  card: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 6,
    padding: 8,
    gap: 8,
  },
  cardImg: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 4,
    backgroundColor: '#fafafa',
  },
  cardDesc: { fontSize: 13, color: '#374151' },
  delText: { fontSize: 13, color: '#b91c1c' },
  error: { fontSize: 13, color: '#b91c1c' },
});

type ProjectWithStyle = { visualStyleId?: string | null } | undefined;

/**
 * Production images for a subject (storyboard/wardrobe/makeup/vehicle/set-dressing) — native mirror of the web
 * `ProductionImagesSection`. Mirrors the web's direct `sw.createProductionImages(...)` generate/upload/delete
 * (these are synchronous image CRUD, not an AI-credit flow). The two web-only bits move app-side: image bytes
 * via the injected `loadImage(imageId)` (RN has no `Blob`/`createObjectURL`), and the react-router "choose a
 * style" link via the injected `onChooseStyle` callback.
 */
export function ProductionImagesSection({
  documentId,
  projectId,
  kind,
  subjectId,
  images,
  onChange,
  loadImage,
  onChooseStyle,
  pickImage,
  characters = [],
  initialDescription = '',
  labels,
}: {
  documentId: string;
  projectId: string;
  kind: ProductionKind;
  subjectId: string;
  images: ProductionImage[];
  onChange(images: ProductionImage[]): void;
  /** App fetches an image's bytes and returns a uri. */
  loadImage(imageId: string): Promise<string>;
  /** Navigate to the project's image-style settings (web used a react-router Link). */
  onChooseStyle?(): void;
  pickImage(): Promise<string | null>;
  characters?: { id: string; name: string }[];
  initialDescription?: string;
  labels?: Partial<ProductionImagesLabels>;
}) {
  const l = {
    ...DEFAULT_LABELS,
    ...labels,
    titles: { ...DEFAULT_TITLES, ...labels?.titles },
  };
  const project = useProject(projectId);
  const sw = useScreenwriter();
  const styleId =
    (project.data as (typeof project.data & ProjectWithStyle) | undefined)
      ?.visualStyleId ?? null;
  const [description, setDescription] = useState(initialDescription);
  const [characterId, setCharacterId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [urls, setUrls] = useState<Record<string, string>>({});
  const visible = styleId
    ? images.filter(image => image.styleId === styleId)
    : [];
  const needsCharacter = kind === 'wardrobe' || kind === 'makeupHair';
  const idsKey = images.map(image => image.id).join(',');

  useEffect(() => {
    let active = true;
    void (async () => {
      const entries = await Promise.all(
        visible.map(async image => {
          const uri = await loadImage(image.id).catch(() => null);
          return uri ? ([image.id, uri] as const) : null;
        })
      );
      if (active)
        setUrls(
          Object.fromEntries(
            entries.filter((e): e is readonly [string, string] => !!e)
          )
        );
    })().catch(() => active && setError(l.loadError));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, kind, subjectId, styleId, idsKey]);

  const generate = async () => {
    if (
      !styleId ||
      description.trim().length < 3 ||
      busy ||
      (needsCharacter && !characterId)
    )
      return;
    setBusy(true);
    setError('');
    try {
      const character = characters.find(item => item.id === characterId);
      const text = character
        ? `For character ${character.name}: ${description.trim()}`
        : description.trim();
      const result = await sw
        .createProductionImages(documentId, kind, subjectId)
        .generate({ description: text });
      onChange([
        ...images,
        {
          id: result.id,
          description: description.trim(),
          styleId: result.styleId,
          ...(character ? { characterId: character.id } : {}),
        },
      ]);
      setDescription('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l.generateError);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (imageId: string) => {
    setBusy(true);
    setError('');
    try {
      await sw
        .createProductionImages(documentId, kind, subjectId)
        .delete(imageId);
      onChange(images.filter(image => image.id !== imageId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : l.deleteError);
    } finally {
      setBusy(false);
    }
  };

  const createDisabled =
    !styleId ||
    busy ||
    description.trim().length < 3 ||
    (needsCharacter && !characterId);
  return (
    <View style={styles.root} testID={`${kind}-images`}>
      <Text style={styles.title}>{l.titles[kind]}</Text>
      {!styleId ? (
        <Text style={styles.styleLink} onPress={() => onChooseStyle?.()}>
          {l.chooseStyle}
        </Text>
      ) : null}
      {needsCharacter ? (
        <View>
          <Text style={styles.fieldLabel}>{l.character}</Text>
          <ChipSelect
            options={characters.map(c => ({ value: c.id, label: c.name }))}
            value={characterId}
            onChange={setCharacterId}
            accessibilityLabel={l.character}
          />
        </View>
      ) : null}
      <View>
        <Text style={styles.fieldLabel}>{l.describe}</Text>
        <TextInput
          style={styles.input}
          multiline
          value={description}
          onChangeText={setDescription}
          placeholder={l.describePlaceholder}
        />
      </View>
      <View style={styles.row}>
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={l.create}
          disabled={createDisabled}
          onPress={() => void generate()}
          style={[
            styles.createBtn,
            createDisabled ? styles.createBtnDisabled : null,
          ]}
        >
          <Text style={styles.createText}>{busy ? l.working : l.create}</Text>
        </Pressable>
        <ImageUploadButton
          label={l.upload}
          disabled={!styleId || busy}
          pickImage={pickImage}
          onUpload={async dataUrl => {
            const character = characters.find(item => item.id === characterId);
            const result = await sw
              .createProductionImages(documentId, kind, subjectId)
              .upload(dataUrl);
            onChange([
              ...images,
              {
                id: result.id,
                description: description.trim(),
                styleId: result.styleId,
                ...(character ? { characterId: character.id } : {}),
              },
            ]);
            setDescription('');
          }}
        />
      </View>
      <View style={styles.grid}>
        {visible.map(image => (
          <View key={image.id} style={styles.cell}>
            <View style={styles.card}>
              {urls[image.id] ? (
                <Image
                  source={{ uri: urls[image.id] }}
                  accessibilityLabel={image.description}
                  resizeMode='cover'
                  style={styles.cardImg}
                />
              ) : (
                <View style={styles.cardImg} />
              )}
              <Text style={styles.cardDesc}>{image.description}</Text>
              <Pressable
                disabled={busy}
                onPress={() => void remove(image.id)}
                accessibilityRole='button'
                accessibilityLabel={l.deleteImage}
              >
                <Text style={[styles.delText, busy ? { opacity: 0.4 } : null]}>
                  {l.deleteImage}
                </Text>
              </Pressable>
            </View>
          </View>
        ))}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}
