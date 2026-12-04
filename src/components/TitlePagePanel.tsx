import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import { useModelTick } from '../hooks/useModelTick';

type Field =
  | 'title'
  | 'author'
  | 'basedOn'
  | 'contact'
  | 'draftDate'
  | 'copyright'
  | 'notes';

interface FieldDef {
  field: Field;
  label: string;
  multiline?: boolean;
  hint?: string;
}

/** Pre-localized field labels/hints + the intro blurb; defaults match the web wording. */
export interface TitlePageLabels {
  blurb: string;
  fields: Record<Field, { label: string; hint?: string }>;
}

const DEFAULT_LABELS: TitlePageLabels = {
  blurb:
    'Shown as the first, unnumbered page in the Pages view. Leave everything empty for no title page.',
  fields: {
    title: { label: 'Title' },
    author: { label: 'Written by', hint: 'Author name(s)' },
    basedOn: { label: 'Based on', hint: 'e.g. Based on the novel by ...' },
    contact: { label: 'Contact', hint: 'Name, email, phone' },
    draftDate: { label: 'Draft date' },
    copyright: { label: 'Copyright' },
    notes: { label: 'Notes' },
  },
};

const LAYOUT: FieldDef[] = [
  { field: 'title', label: 'Title' },
  { field: 'author', label: 'Written by' },
  { field: 'basedOn', label: 'Based on' },
  { field: 'contact', label: 'Contact', multiline: true },
  { field: 'draftDate', label: 'Draft date' },
  { field: 'copyright', label: 'Copyright' },
  { field: 'notes', label: 'Notes', multiline: true },
];

const styles = StyleSheet.create({
  root: { gap: 10 },
  blurb: { fontSize: 12, color: '#737373' },
  field: { gap: 2 },
  label: { fontSize: 12, fontWeight: '500', color: '#404040' },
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
  multiline: { minHeight: 64, textAlignVertical: 'top' },
});

/** Title page fields; each edit goes through the `title.setField` command, so it syncs like any other edit. */
export function TitlePagePanel({
  host,
  labels,
}: {
  host: ScriptEditorHost;
  labels?: Partial<TitlePageLabels>;
}) {
  useModelTick(host);
  const l = {
    ...DEFAULT_LABELS,
    ...labels,
    fields: { ...DEFAULT_LABELS.fields, ...labels?.fields },
  };
  const stored = (f: Field): string =>
    (
      host.model.titlePage().fields as Record<
        string,
        { text?: string } | undefined
      >
    )[f]?.text ?? '';
  const [draft, setDraft] = useState<Record<string, string>>({});
  const focused = useRef<string | null>(null);

  // Show remote changes to fields the writer is not typing in. Runs every render by design: it polls
  // the stored title fields and is idempotent (setDraft returns the same ref when nothing changed).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    setDraft(d => {
      const next = { ...d };
      for (const { field } of LAYOUT)
        if (focused.current !== field) next[field] = stored(field);
      return LAYOUT.every(({ field }) => next[field] === d[field]) ? d : next;
    });
  });

  const change = (field: Field, text: string) => {
    setDraft(d => ({ ...d, [field]: text }));
    host.execute([{ id: 'title.setField', params: { field, text } }], {
      kind: 'local-typing',
      groupKey: `title:${field}`,
    });
  };

  return (
    <View style={styles.root} testID='title-page-panel'>
      <Text style={styles.blurb}>{l.blurb}</Text>
      {LAYOUT.map(({ field, multiline }) => {
        const f = l.fields[field];
        return (
          <View key={field} style={styles.field}>
            <Text style={styles.label}>{f.label}</Text>
            <TextInput
              testID={`title-${field}`}
              accessibilityLabel={f.label}
              style={[styles.input, multiline ? styles.multiline : null]}
              multiline={multiline}
              autoCorrect={!['author', 'contact', 'draftDate'].includes(field)}
              placeholder={f.hint}
              placeholderTextColor='#9ca3af'
              value={draft[field] ?? stored(field)}
              onFocus={() => (focused.current = field)}
              onBlur={() => (focused.current = null)}
              onChangeText={t => change(field, t)}
            />
          </View>
        );
      })}
    </View>
  );
}
