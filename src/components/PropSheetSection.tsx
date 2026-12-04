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
  runGeneratePropLooks,
  runGeneratePropSheet,
} from '@sudobility/screenwriter_lib';
import type { PropVisualState } from '@sudobility/screenwriter_types';
import { useAiActions } from '../hooks/useAiActions';
import { AiNotices } from './AiNotices';
import { AiRunButton } from './AiRunButton';
import { ImageUploadButton } from './ImageUploadButton';

const empty: PropVisualState = {
  description: '',
  looksImageId: null,
  selectedLook: null,
  sheetImageId: null,
};

/** Pre-localized copy for {@link PropSheetSection}; defaults match the web wording. */
export interface PropSheetLabels {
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

const DEFAULT_LABELS: PropSheetLabels = {
  heading: 'AI prop sheet',
  blurb:
    'Describe the look, choose one of 16 alternatives, then generate eight views around the prop.',
  appearance: 'Prop appearance',
  appearancePlaceholder:
    'Shape, material, color, wear, scale, and other visual details',
  generateLooks: 'Generate 16 looks',
  regenerateLooks: 'Regenerate 16 looks',
  generating: 'Generating…',
  uploadSheet: 'Upload a prop sheet',
  replaceSheet: 'Replace with an uploaded sheet',
  generateView: 'Generate eight-view sheet',
  fixtureNote: 'Prop images require a live image generation endpoint.',
  loadLooksError: 'Could not load the alternatives.',
  loadSheetError: 'Could not load the prop sheet.',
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

/** AI prop sheet — native mirror of the web `PropSheetSection`; same injected byte/upload seams as CharacterSheetSection. */
export function PropSheetSection({
  documentId,
  propId,
  value,
  onChange,
  loadLooks,
  loadSheet,
  uploadSheet,
  pickImage,
  labels,
}: {
  documentId: string;
  propId: string;
  value: PropVisualState | null;
  onChange(value: PropVisualState): void;
  loadLooks(looksImageId: string): Promise<string[]>;
  loadSheet(sheetImageId: string): Promise<string>;
  uploadSheet(dataUrl: string): Promise<string>;
  pickImage(): Promise<string | null>;
  labels?: Partial<PropSheetLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const ai = useAiActions();
  const state = value ?? empty;
  const [description, setDescription] = useState(state.description);
  const [tiles, setTiles] = useState<string[]>([]);
  const [sheetUri, setSheetUri] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    setDescription(state.description);
  }, [propId, state.description]);

  useEffect(() => {
    if (!state.looksImageId) {
      setTiles([]);
      return;
    }
    let active = true;
    setTiles([]);
    void loadLooks(state.looksImageId)
      .then(t => active && setTiles(t))
      .catch(() => active && setLoadError(l.loadLooksError));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, propId, state.looksImageId]);

  useEffect(() => {
    if (!state.sheetImageId) {
      setSheetUri(null);
      return;
    }
    let active = true;
    void loadSheet(state.sheetImageId)
      .then(u => active && setSheetUri(u))
      .catch(() => active && setLoadError(l.loadSheetError));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, propId, state.sheetImageId]);

  const text = description.trim();
  const generateLooks = async () => {
    if (text.length < 3) return;
    setLoadError(null);
    const out = await runGeneratePropLooks(ai, documentId, propId, text);
    if (out.status === 'ok')
      onChange({
        description: text,
        looksImageId: out.result.id,
        selectedLook: null,
        sheetImageId: null,
      });
  };
  const generateSheet = async () => {
    if (state.selectedLook === null || !tiles[state.selectedLook]) return;
    setLoadError(null);
    const out = await runGeneratePropSheet(ai, documentId, propId, {
      description: state.description,
      selectedLook: state.selectedLook,
      referenceImage: tiles[state.selectedLook]!,
    });
    if (out.status === 'ok')
      onChange({ ...state, sheetImageId: out.result.id });
  };

  const canGenerate = !ai.busy && ai.mode === 'live' && text.length >= 3;
  return (
    <View style={styles.root} testID='prop-sheet-section'>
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
          testID='prop-appearance'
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
        <View style={styles.grid} accessibilityLabel='Prop looks'>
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
                  accessibilityLabel={`Prop look ${index + 1}`}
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
          accessibilityLabel='Eight views around the selected prop'
          resizeMode='contain'
          style={styles.sheet}
        />
      ) : null}
      <AiNotices ai={ai} />
      {loadError ? <Text style={styles.error}>{loadError}</Text> : null}
    </View>
  );
}
