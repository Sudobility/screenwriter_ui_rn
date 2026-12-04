import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import {
  runGenerateCharacterSkeleton,
  SKELETON_SECTIONS,
  type Skeleton,
} from '@sudobility/screenwriter_lib';
import { useAiActions } from '../hooks/useAiActions';
import { AiNotices } from './AiNotices';
import { AiRunButton } from './AiRunButton';

const fieldLabel = (key: string) =>
  Object.values(SKELETON_SECTIONS)
    .flatMap(s => s.fields)
    .find(f => f.key === key)?.label ?? key;

/** Pre-localized copy for {@link GenerateSkeletonBox}; defaults match the web wording. */
export interface GenerateSkeletonLabels {
  toggle: string;
  prompt: string;
  placeholder: string;
  generate: string;
  generating: string;
  close: string;
  nothing: string;
  filled: (fields: string[]) => string;
}

const DEFAULT_LABELS: GenerateSkeletonLabels = {
  toggle: '✨ Generate from description',
  prompt: 'Describe the character in your own words',
  placeholder:
    "e.g. Maya is a 47 year old trauma surgeon who hasn't slept properly in years...",
  generate: 'Generate skeleton',
  generating: 'Generating...',
  close: 'Close',
  nothing:
    'Nothing new to fill in: every field the description covers already has a value.',
  filled: fields =>
    `Filled in ${fields.length} field${fields.length === 1 ? '' : 's'}: ${fields.join(', ')}. Fields you had already filled in were kept.`,
};

const styles = StyleSheet.create({
  box: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 6,
    padding: 12,
    backgroundColor: '#fafafa',
    gap: 8,
  },
  prompt: { fontSize: 12, color: '#737373' },
  input: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    backgroundColor: '#ffffff',
    fontSize: 13,
    color: '#111827',
    minHeight: 80,
    textAlignVertical: 'top',
  },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  note: { fontSize: 12, color: '#166534' },
});

/**
 * "Generate from description" for a character skeleton: the writer pastes a free-form paragraph, the AI returns a
 * structured skeleton, and it is merged onto the one being edited — filling blank fields only. Native mirror of the
 * web `GenerateSkeletonBox`.
 */
export function GenerateSkeletonBox({
  existing,
  onApply,
  labels,
}: {
  existing: Skeleton;
  onApply(merged: Skeleton): void;
  labels?: Partial<GenerateSkeletonLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const ai = useAiActions();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [note, setNote] = useState<string | null>(null);

  const generate = async () => {
    setNote(null);
    const out = await runGenerateCharacterSkeleton(ai, existing, text);
    if (out.status !== 'ok') return;
    onApply(out.result.skeleton);
    setNote(
      out.result.filled.length === 0
        ? l.nothing
        : l.filled(out.result.filled.map(fieldLabel))
    );
    setText('');
  };

  if (!open) {
    return (
      <AiRunButton
        label={l.toggle}
        variant='secondary'
        onPress={() => setOpen(true)}
        testID='ai-skeleton-toggle'
      />
    );
  }
  return (
    <View style={styles.box} testID='ai-skeleton-box'>
      <Text style={styles.prompt}>{l.prompt}</Text>
      <TextInput
        style={styles.input}
        testID='ai-skeleton-text'
        multiline
        value={text}
        onChangeText={setText}
        placeholder={l.placeholder}
      />
      <View style={styles.row}>
        <AiRunButton
          label={l.generate}
          busyLabel={l.generating}
          variant='secondary'
          busy={ai.busy}
          disabled={!text.trim() || !ai.available}
          onPress={() => void generate()}
          testID='ai-skeleton-generate'
        />
        <AiRunButton
          label={l.close}
          variant='secondary'
          disabled={ai.busy}
          onPress={() => setOpen(false)}
        />
      </View>
      <AiNotices ai={ai} showCredits />
      {note ? (
        <Text
          style={styles.note}
          testID='ai-skeleton-result'
          accessibilityRole='text'
        >
          {note}
        </Text>
      ) : null}
    </View>
  );
}
