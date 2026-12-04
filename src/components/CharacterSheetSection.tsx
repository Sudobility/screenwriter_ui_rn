import { useEffect, useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  runGenerateCharacterLooks,
  runGenerateCharacterSheet,
} from '@sudobility/screenwriter_lib';
import type { CharacterVisualState } from '@sudobility/screenwriter_types';
import { useAiActions } from '../hooks/useAiActions';
import { AiNotices } from './AiNotices';
import { AiRunButton } from './AiRunButton';
import { ImageUploadButton } from './ImageUploadButton';

const empty: CharacterVisualState = {
  description: '',
  looksImageId: null,
  selectedLook: null,
  sheetImageId: null,
};

/** Pre-localized copy for {@link CharacterSheetSection}; defaults match the web wording. */
export interface CharacterSheetLabels {
  heading: string;
  blurb: string;
  appearance: string;
  appearancePlaceholder: string;
  generateLooks: string;
  regenerateLooks: string;
  generating: string;
  uploadSheet: string;
  replaceSheet: string;
  generateView: string;
  fixtureNote: string;
  loadLooksError: string;
  loadSheetError: string;
}

const DEFAULT_LABELS: CharacterSheetLabels = {
  heading: 'AI character sheet',
  blurb:
    'Generate 16 looks from the character sheet, choose one, then generate eight views around the character. Appearance notes below are optional — they refine the generated looks.',
  appearance: 'Character appearance (optional)',
  appearancePlaceholder:
    'Extra visual details to refine the looks: clothing, mood, lighting, and so on',
  generateLooks: 'Generate 16 looks',
  regenerateLooks: 'Regenerate 16 looks',
  generating: 'Generating…',
  uploadSheet: 'Upload a character sheet',
  replaceSheet: 'Replace with an uploaded sheet',
  generateView: 'Generate eight-view sheet',
  fixtureNote: 'Character images require a live image generation endpoint.',
  loadLooksError: 'Could not load the alternatives.',
  loadSheetError: 'Could not load the character sheet.',
};

const styles = StyleSheet.create({
  root: {
    gap: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    padding: 16,
  },
  heading: { fontSize: 15, fontWeight: '600', color: '#111827' },
  blurb: { fontSize: 13, color: '#525252' },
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
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '25%', padding: 2 },
  tile: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: 'transparent',
    overflow: 'hidden',
  },
  tileSelected: { borderColor: '#2563eb' },
  tileImg: { width: '100%', height: '100%' },
  sheet: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  note: { fontSize: 12, color: '#525252' },
  error: { fontSize: 13, color: '#dc2626' },
});

/**
 * AI character sheet — native mirror of the web `CharacterSheetSection`. The browser canvas crop
 * (`cropLooks`), `Blob`/`createImageBitmap`/`URL.createObjectURL` byte work and `<input type=file>` move
 * app-side behind injected seams: `loadLooks` returns the 16 look tiles as `data:` URLs (so a chosen tile
 * can be sent back as `referenceImage`), `loadSheet` returns the eight-view sheet uri, `uploadSheet` stores a
 * picked PNG and returns its new image id, and `pickImage` is a native picker. AI generation goes through the
 * shared lib flows.
 */
export function CharacterSheetSection({
  documentId,
  characterId,
  characterInfo,
  value,
  onChange,
  loadLooks,
  loadSheet,
  uploadSheet,
  pickImage,
  labels,
}: {
  documentId: string;
  characterId: string;
  characterInfo: string;
  value: CharacterVisualState | null;
  onChange(value: CharacterVisualState): void;
  /** App fetches the looks image and crops it into 16 `data:` URL tiles. */
  loadLooks(looksImageId: string): Promise<string[]>;
  /** App fetches the eight-view sheet image and returns a uri. */
  loadSheet(sheetImageId: string): Promise<string>;
  /** App uploads the picked PNG `data:` URL as the sheet and returns the new image id. */
  uploadSheet(dataUrl: string): Promise<string>;
  /** Native image picker returning a PNG `data:` URL (or null if cancelled). */
  pickImage(): Promise<string | null>;
  labels?: Partial<CharacterSheetLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const ai = useAiActions();
  const state = value ?? empty;
  const [description, setDescription] = useState(state.description);
  const [tiles, setTiles] = useState<string[]>([]);
  const [sheetUri, setSheetUri] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const composed = [characterInfo, description]
    .map(s => s.trim())
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 2000)
    .trim();

  useEffect(() => {
    setDescription(state.description);
  }, [characterId, state.description]);

  useEffect(() => {
    if (!state.looksImageId) {
      setTiles([]);
      return;
    }
    let active = true;
    setTiles([]);
    void loadLooks(state.looksImageId)
      .then(t => {
        if (active) setTiles(t);
      })
      .catch(() => {
        if (active) setLoadError(l.loadLooksError);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, characterId, state.looksImageId]);

  useEffect(() => {
    if (!state.sheetImageId) {
      setSheetUri(null);
      return;
    }
    let active = true;
    void loadSheet(state.sheetImageId)
      .then(u => {
        if (active) setSheetUri(u);
      })
      .catch(() => {
        if (active) setLoadError(l.loadSheetError);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, characterId, state.sheetImageId]);

  const generateLooks = async () => {
    if (composed.length < 3) return;
    setLoadError(null);
    const out = await runGenerateCharacterLooks(
      ai,
      documentId,
      characterId,
      composed
    );
    if (out.status === 'ok')
      onChange({
        description: description.trim(),
        looksImageId: out.result.id,
        selectedLook: null,
        sheetImageId: null,
      });
  };

  const generateSheet = async () => {
    if (
      state.selectedLook === null ||
      !tiles[state.selectedLook] ||
      composed.length < 3
    )
      return;
    setLoadError(null);
    const out = await runGenerateCharacterSheet(ai, documentId, characterId, {
      description: composed,
      selectedLook: state.selectedLook,
      referenceImage: tiles[state.selectedLook]!,
    });
    if (out.status === 'ok')
      onChange({ ...state, sheetImageId: out.result.id });
  };

  const canGenerate = !ai.busy && ai.mode === 'live' && composed.length >= 3;
  return (
    <View style={styles.root} testID='character-sheet-section'>
      <View>
        <Text style={styles.heading}>{l.heading}</Text>
        <Text style={styles.blurb}>{l.blurb}</Text>
      </View>
      <View>
        <Text style={styles.fieldLabel}>{l.appearance}</Text>
        <TextInput
          style={styles.input}
          multiline
          value={description}
          onChangeText={setDescription}
          placeholder={l.appearancePlaceholder}
          testID='character-appearance'
        />
      </View>
      <View style={styles.row}>
        <AiRunButton
          label={
            ai.busy
              ? l.generating
              : state.looksImageId
                ? l.regenerateLooks
                : l.generateLooks
          }
          busy={ai.busy}
          disabled={!canGenerate}
          onPress={() => void generateLooks()}
        />
        <ImageUploadButton
          label={state.sheetImageId ? l.replaceSheet : l.uploadSheet}
          pickImage={pickImage}
          onUpload={async dataUrl => {
            const id = await uploadSheet(dataUrl);
            onChange({ ...state, sheetImageId: id });
          }}
        />
      </View>
      {tiles.length === 16 ? (
        <View style={styles.grid} accessibilityLabel='Character looks'>
          {tiles.map((src, index) => (
            <View key={index} style={styles.cell}>
              <Pressable
                accessibilityRole='button'
                accessibilityLabel={`Choose look ${index + 1}`}
                accessibilityState={{ selected: state.selectedLook === index }}
                onPress={() =>
                  onChange({
                    ...state,
                    selectedLook: index,
                    sheetImageId: null,
                  })
                }
                style={[
                  styles.tile,
                  state.selectedLook === index ? styles.tileSelected : null,
                ]}
              >
                <Image
                  source={{ uri: src }}
                  accessibilityLabel={`Character look ${index + 1}`}
                  resizeMode='cover'
                  style={styles.tileImg}
                />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {state.selectedLook !== null ? (
        <AiRunButton
          label={ai.busy ? l.generating : l.generateView}
          busy={ai.busy}
          disabled={
            !ai.busy && (ai.mode !== 'live' || !tiles[state.selectedLook])
          }
          onPress={() => void generateSheet()}
        />
      ) : null}
      {ai.mode === 'fixture' ? (
        <Text style={styles.note}>{l.fixtureNote}</Text>
      ) : null}
      {sheetUri ? (
        <Image
          source={{ uri: sheetUri }}
          accessibilityLabel='Eight views around the selected character'
          resizeMode='contain'
          style={styles.sheet}
        />
      ) : null}
      <AiNotices ai={ai} />
      {loadError ? <Text style={styles.error}>{loadError}</Text> : null}
    </View>
  );
}
