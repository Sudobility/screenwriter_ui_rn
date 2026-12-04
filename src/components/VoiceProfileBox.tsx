import { StyleSheet, Text, View } from 'react-native';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import type { VoiceProfile } from '@sudobility/screenwriter_types';
import { characterLines, runVoiceProfile } from '@sudobility/screenwriter_lib';
import { useAiActions } from '../hooks/useAiActions';
import { AiNotices } from './AiNotices';
import { AiRunButton } from './AiRunButton';

const FIELDS: { key: keyof VoiceProfile; label: string }[] = [
  { key: 'summary', label: 'Summary' },
  { key: 'vocabulary', label: 'Vocabulary' },
  { key: 'rhythm', label: 'Rhythm' },
  { key: 'tics', label: 'Habits' },
  { key: 'sample', label: 'Sample line' },
];

/** Pre-localized copy for {@link VoiceProfileBox}; defaults match the web wording. */
export interface VoiceProfileLabels {
  heading: string;
  blurb: (lineCount: number) => string;
  analysing: string;
  noDialogue: string;
  generate: string;
  regenerate: string;
}

const DEFAULT_LABELS: VoiceProfileLabels = {
  heading: 'Voice profile',
  blurb: n =>
    `How this character speaks, from their ${n} line${n === 1 ? '' : 's'} in the script. A reference only — it never changes the script.`,
  analysing: 'Analysing…',
  noDialogue: 'No dialogue yet',
  generate: 'Generate voice profile',
  regenerate: 'Regenerate',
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
  view: {
    gap: 6,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#ffffff',
    borderRadius: 6,
    padding: 8,
  },
  fieldLabel: { fontSize: 11, fontWeight: '600', color: '#737373' },
  fieldText: { fontSize: 12, color: '#262626' },
});

/**
 * A character's "voice profile": how they speak, generated from their own lines in the script and stored on the
 * character entity (`fields.voiceProfile`). A reference for keeping dialogue consistent — it does not change the
 * script. Native mirror of the web `VoiceProfileBox`.
 */
export function VoiceProfileBox({
  host,
  name,
  aliases,
  value,
  onChange,
  labels,
}: {
  host: ScriptEditorHost;
  name: string;
  aliases: string[];
  value: VoiceProfile | null;
  onChange(profile: VoiceProfile): void;
  labels?: Partial<VoiceProfileLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const ai = useAiActions();
  const lineCount = characterLines(host, [name, ...aliases]).length;

  const generate = async () => {
    const out = await runVoiceProfile(ai, host, name, aliases);
    if (out.status === 'ok') onChange(out.result);
  };

  return (
    <View style={styles.root} testID='voice-profile-box'>
      <Text style={styles.heading}>{l.heading}</Text>
      <Text style={styles.blurb}>{l.blurb(lineCount)}</Text>
      <AiRunButton
        label={
          lineCount === 0 ? l.noDialogue : value ? l.regenerate : l.generate
        }
        busyLabel={l.analysing}
        busy={ai.busy}
        disabled={!ai.available || lineCount === 0}
        onPress={() => void generate()}
        testID='voice-profile-generate'
      />
      <AiNotices ai={ai} showTestBanner={false} />
      {value ? (
        <View style={styles.view} testID='voice-profile-view'>
          {FIELDS.map(f =>
            value[f.key] ? (
              <View key={f.key}>
                <Text style={styles.fieldLabel}>{f.label}</Text>
                <Text
                  style={styles.fieldText}
                  testID={`voice-profile-${f.key}`}
                  selectable
                >
                  {value[f.key]}
                </Text>
              </View>
            ) : null
          )}
        </View>
      ) : null}
    </View>
  );
}
