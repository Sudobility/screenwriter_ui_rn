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
  runGenerateLocationLooks,
  runGenerateLocationTimes,
} from '@sudobility/screenwriter_lib';
import {
  LOCATION_IMAGE_TIMES,
  type LocationImageTime,
  type LocationVisualState,
} from '@sudobility/screenwriter_types';
import { useAiActions } from '../hooks/useAiActions';
import { AiNotices } from './AiNotices';
import { AiRunButton } from './AiRunButton';
import { ImageUploadButton } from './ImageUploadButton';

const empty: LocationVisualState = {
  description: '',
  looksImageId: null,
  selectedLook: null,
  timeImageIds: {},
};

/** Pre-localized copy for {@link LocationSheetSection}; defaults match the web wording. */
export interface LocationSheetLabels {
  heading: string;
  blurb: string;
  appearance: string;
  appearancePlaceholder: string;
  generateLooks: string;
  regenerateLooks: string;
  generating: string;
  uploadHint: string;
  uploadTime: (time: string) => string;
  generateTimes: string;
  generatingTimes: string;
  fixtureNote: string;
  loadLooksError: string;
  loadImagesError: string;
}

const DEFAULT_LABELS: LocationSheetLabels = {
  heading: 'AI location sheet',
  blurb:
    'Choose one of 16 location designs, then generate separate images for morning, noon, afternoon, and night.',
  appearance: 'Location appearance',
  appearancePlaceholder:
    'Architecture, setting, era, materials, mood, and other visual details',
  generateLooks: 'Generate 16 locations',
  regenerateLooks: 'Regenerate 16 locations',
  generating: 'Generating…',
  uploadHint: 'Or upload your own image for each time of day:',
  uploadTime: time => `Upload ${time}`,
  generateTimes: 'Generate four times of day',
  generatingTimes: 'Generating four images…',
  fixtureNote: 'Location images require a live image generation endpoint.',
  loadLooksError: 'Could not load the location alternatives.',
  loadImagesError: 'Could not load the location images.',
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
  hint: { fontSize: 13, color: '#525252' },
  uploads: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
  timesGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  timeCell: { width: '50%', padding: 4, gap: 4 },
  timeImg: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  timeCaption: { fontSize: 13, color: '#374151', textTransform: 'capitalize' },
  note: { fontSize: 12, color: '#525252' },
  error: { fontSize: 13, color: '#dc2626' },
});

/**
 * AI location sheet — native mirror of the web `LocationSheetSection`. Byte work moves app-side behind seams:
 * `loadLooks` returns the 16 look tiles as `data:` URLs, `loadTimeImage(time,imageId)` returns a time-of-day uri,
 * `uploadTime(time,dataUrl)` stores a picked PNG and returns its new image id. AI generation uses the lib flows.
 */
export function LocationSheetSection({
  documentId,
  locationId,
  locationName,
  value,
  onChange,
  loadLooks,
  loadTimeImage,
  uploadTime,
  pickImage,
  labels,
}: {
  documentId: string;
  locationId: string;
  locationName: string;
  value: LocationVisualState | null;
  onChange(value: LocationVisualState): void;
  loadLooks(looksImageId: string): Promise<string[]>;
  loadTimeImage(time: LocationImageTime, imageId: string): Promise<string>;
  uploadTime(time: LocationImageTime, dataUrl: string): Promise<string>;
  pickImage(): Promise<string | null>;
  labels?: Partial<LocationSheetLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const ai = useAiActions();
  const state = value ?? empty;
  const [description, setDescription] = useState(state.description);
  const [tiles, setTiles] = useState<string[]>([]);
  const [timeUris, setTimeUris] = useState<
    Partial<Record<LocationImageTime, string>>
  >({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const timeIds = LOCATION_IMAGE_TIMES.map(
    time => state.timeImageIds?.[time] ?? ''
  ).join('|');

  useEffect(() => {
    setDescription(state.description);
  }, [locationId, state.description]);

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
  }, [documentId, locationId, state.looksImageId]);

  useEffect(() => {
    const ids = state.timeImageIds ?? {};
    let active = true;
    setTimeUris({});
    void Promise.all(
      LOCATION_IMAGE_TIMES.map(async time => {
        const id = ids[time];
        if (!id) return null;
        const uri = await loadTimeImage(time, id);
        return { time, uri };
      })
    )
      .then(images => {
        if (!active) return;
        setTimeUris(
          Object.fromEntries(
            images
              .filter(
                (i): i is { time: LocationImageTime; uri: string } => i !== null
              )
              .map(i => [i.time, i.uri])
          )
        );
      })
      .catch(() => active && setLoadError(l.loadImagesError));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, locationId, timeIds]);

  const text = description.trim();
  const generateLooks = async () => {
    if (text.length < 3) return;
    setLoadError(null);
    const out = await runGenerateLocationLooks(
      ai,
      documentId,
      locationId,
      text
    );
    if (out.status === 'ok')
      onChange({
        description: text,
        looksImageId: out.result.id,
        selectedLook: null,
        timeImageIds: {},
      });
  };
  const generateTimes = async () => {
    if (state.selectedLook === null || !tiles[state.selectedLook]) return;
    setLoadError(null);
    const out = await runGenerateLocationTimes(ai, documentId, locationId, {
      description: state.description,
      selectedLook: state.selectedLook,
      referenceImage: tiles[state.selectedLook]!,
    });
    if (out.status === 'ok')
      onChange({ ...state, timeImageIds: out.result.images });
  };

  const canGenerate = !ai.busy && ai.mode === 'live' && text.length >= 3;
  return (
    <View style={styles.root} testID='location-sheet-section'>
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
          testID='location-appearance'
        />
      </View>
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
      <View>
        <Text style={styles.hint}>{l.uploadHint}</Text>
        <View style={styles.uploads}>
          {LOCATION_IMAGE_TIMES.map(time => (
            <ImageUploadButton
              key={time}
              label={l.uploadTime(time)}
              pickImage={pickImage}
              onUpload={async dataUrl => {
                const id = await uploadTime(time, dataUrl);
                onChange({
                  ...state,
                  timeImageIds: { ...state.timeImageIds, [time]: id },
                });
              }}
            />
          ))}
        </View>
      </View>
      {tiles.length === 16 ? (
        <View style={styles.grid} accessibilityLabel='Location designs'>
          {tiles.map((src, index) => (
            <View key={index} style={styles.cell}>
              <Pressable
                accessibilityRole='button'
                accessibilityLabel={`Choose location ${index + 1}`}
                accessibilityState={{ selected: state.selectedLook === index }}
                onPress={() =>
                  onChange({ ...state, selectedLook: index, timeImageIds: {} })
                }
                style={[
                  styles.tile,
                  state.selectedLook === index ? styles.tileSelected : null,
                ]}
              >
                <Image
                  source={{ uri: src }}
                  accessibilityLabel={`Location design ${index + 1}`}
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
          label={ai.busy ? l.generatingTimes : l.generateTimes}
          busy={ai.busy}
          disabled={
            !ai.busy && (ai.mode !== 'live' || !tiles[state.selectedLook])
          }
          onPress={() => void generateTimes()}
        />
      ) : null}
      {Object.keys(timeUris).length > 0 ? (
        <View style={styles.timesGrid}>
          {LOCATION_IMAGE_TIMES.map(time =>
            timeUris[time] ? (
              <View key={time} style={styles.timeCell}>
                <Image
                  source={{ uri: timeUris[time] }}
                  accessibilityLabel={`${locationName} in the ${time}`}
                  resizeMode='cover'
                  style={styles.timeImg}
                />
                <Text style={styles.timeCaption}>{time}</Text>
              </View>
            ) : null
          )}
        </View>
      ) : null}
      {ai.mode === 'fixture' ? (
        <Text style={styles.note}>{l.fixtureNote}</Text>
      ) : null}
      <AiNotices ai={ai} />
      {loadError ? <Text style={styles.error}>{loadError}</Text> : null}
    </View>
  );
}
