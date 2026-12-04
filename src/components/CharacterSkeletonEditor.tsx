import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  SKELETON_SECTIONS,
  type Skeleton,
  type SkeletonFieldDef,
  type SkeletonSection,
} from '@sudobility/screenwriter_lib';

const styles = StyleSheet.create({
  root: { gap: 20 },
  section: { gap: 8 },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    color: '#737373',
  },
  field: { gap: 2 },
  group: {
    fontSize: 12,
    fontStyle: 'italic',
    color: '#9ca3af',
    marginBottom: 2,
  },
  label: { fontSize: 12, color: '#737373' },
  required: { color: '#dc2626' },
  inputWrap: { position: 'relative' },
  input: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 13,
    backgroundColor: '#ffffff',
    color: '#111827',
  },
  multiline: { minHeight: 44, textAlignVertical: 'top' },
  inputOptional: { paddingRight: 28 },
  remove: { position: 'absolute', right: 6, top: 6, padding: 2 },
  removeText: { fontSize: 16, color: '#9ca3af', lineHeight: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  chip: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#d4d4d4',
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipText: { fontSize: 12, color: '#737373' },
});

function AddFieldChips({
  fields,
  onAdd,
}: {
  fields: SkeletonFieldDef[];
  onAdd(key: string): void;
}) {
  return (
    <View style={styles.chips} testID='skeleton-add-field-chips'>
      {fields.map(f => (
        <Pressable
          key={f.key}
          style={styles.chip}
          testID={`skeleton-add-field-${f.key}`}
          onPress={() => onAdd(f.key)}
        >
          <Text style={styles.chipText}>+ {f.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Field({
  f,
  value,
  onCommit,
  onRemove,
}: {
  f: SkeletonFieldDef;
  value: string;
  onCommit(v: string): void;
  onRemove?: () => void;
}) {
  const [draft, setDraft] = useState(value);
  // Re-seed when a value arrives from outside (Smart Paste / a collaborator).
  useEffect(() => setDraft(value), [value]);
  const spell = !['age', 'height', 'weight'].includes(f.key);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>
        {f.label}
        {f.required ? <Text style={styles.required}> *</Text> : null}
      </Text>
      <View style={styles.inputWrap}>
        <TextInput
          testID={`skeleton-field-${f.key}`}
          style={[
            styles.input,
            f.multiline ? styles.multiline : null,
            f.required ? null : styles.inputOptional,
          ]}
          multiline={f.multiline}
          autoCorrect={spell}
          value={draft}
          onChangeText={setDraft}
          onBlur={() => onCommit(draft)}
        />
        {!f.required && onRemove ? (
          <Pressable
            style={styles.remove}
            testID={`skeleton-remove-${f.key}`}
            accessibilityLabel={`Remove ${f.label}`}
            onPress={onRemove}
          >
            <Text style={styles.removeText}>×</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/**
 * The structured skeleton form (Physical/Social/Psychological): only Age is required; everything else is optional
 * and shown on demand via one-tap "+ {label}" chips, and removable again (the "×" clears the stored value).
 * Presentational — the caller (`EntityDetailView`) owns reading/writing the skeleton via `entity.update`; give this
 * a fresh `key` (entity id + stage id) when the subject changes so its visible-field state resets. Native mirror of
 * the web `CharacterSkeletonEditor`.
 */
export function CharacterSkeletonEditor({
  skeleton,
  onFieldCommit,
  socialExtra,
}: {
  skeleton: Skeleton;
  onFieldCommit(key: string, value: string): void;
  socialExtra?: ReactNode;
}) {
  const [visible, setVisible] = useState<Set<string>>(() => {
    const v = new Set<string>(['age']);
    for (const section of Object.values(SKELETON_SECTIONS))
      for (const f of section.fields) if (skeleton[f.key]?.trim()) v.add(f.key);
    return v;
  });

  const filledKeys = Object.keys(skeleton)
    .filter(k => skeleton[k]?.trim())
    .sort()
    .join(',');
  useEffect(() => {
    const filled = filledKeys ? filledKeys.split(',') : [];
    setVisible(v =>
      filled.every(k => v.has(k)) ? v : new Set([...v, ...filled])
    );
  }, [filledKeys]);

  const removeField = (key: string) => {
    onFieldCommit(key, '');
    setVisible(v => {
      const next = new Set(v);
      next.delete(key);
      return next;
    });
  };

  return (
    <View style={styles.root} testID='skeleton-editor'>
      {(
        Object.entries(SKELETON_SECTIONS) as [
          SkeletonSection,
          (typeof SKELETON_SECTIONS)[SkeletonSection],
        ][]
      ).map(([sectionKey, section]) => {
        const shown = section.fields.filter(f => visible.has(f.key));
        const remaining = section.fields.filter(f => !visible.has(f.key));
        let lastGroup: string | undefined;
        return (
          <View
            key={sectionKey}
            style={styles.section}
            testID='skeleton-section'
          >
            <Text style={styles.sectionTitle}>{section.title}</Text>
            {sectionKey === 'social' && socialExtra ? (
              <View>{socialExtra}</View>
            ) : null}
            {shown.map(f => {
              const showGroup = f.group !== undefined && f.group !== lastGroup;
              lastGroup = f.group;
              return (
                <View key={f.key}>
                  {showGroup ? (
                    <Text style={styles.group}>{f.group}</Text>
                  ) : null}
                  <Field
                    f={f}
                    value={skeleton[f.key] ?? ''}
                    onCommit={v => onFieldCommit(f.key, v)}
                    onRemove={() => removeField(f.key)}
                  />
                </View>
              );
            })}
            {remaining.length > 0 ? (
              <AddFieldChips
                fields={remaining}
                onAdd={key => setVisible(v => new Set(v).add(key))}
              />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
