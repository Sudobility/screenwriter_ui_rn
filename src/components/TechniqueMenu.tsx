import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  getSelectionStore,
  useEditorSelection,
  type ScriptEditorHost,
} from '@sudobility/writing_ui_rn';
import {
  insertTechnique,
  placeholdersIn,
  techniqueById,
  TECHNIQUES,
} from '@sudobility/screenwriter_lib';

/** Pre-localized copy for {@link TechniqueMenu}; defaults match the web wording. */
export interface TechniqueMenuLabels {
  heading: string;
  done: (label: string, blanks: number) => string;
}

const DEFAULT_LABELS: TechniqueMenuLabels = {
  heading: 'Insert technique',
  done: (label, blanks) =>
    `${label} inserted: fill in the ${blanks} [bracketed] blanks.`,
};

const styles = StyleSheet.create({
  root: { gap: 6 },
  heading: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    color: '#737373',
  },
  chips: { flexDirection: 'row', gap: 6, paddingVertical: 2 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 16,
    backgroundColor: '#ffffff',
  },
  chipText: { fontSize: 13, color: '#374151' },
  done: { fontSize: 12, color: '#737373' },
});

/**
 * "Insert technique": montage, intercut, flashback and the like, written the conventional way with [PLACEHOLDERS]
 * for the writer to fill in. Tapping one inserts it at the caret (undoable), returns focus to the editor, and jumps
 * to its first line. Native mirror of the web `TechniqueMenu` (a design-system `Select` on web → a chip row here,
 * since choosing is an action, not a setting).
 */
export function TechniqueMenu({
  host,
  onInserted,
  labels,
}: {
  host: ScriptEditorHost;
  onInserted(firstElementId: string): void;
  labels?: Partial<TechniqueMenuLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const selection = useEditorSelection(host);
  const [done, setDone] = useState<string | null>(null);

  const insert = (id: string) => {
    const technique = techniqueById(id);
    if (!technique) return;
    const r = insertTechnique(host, technique, selection?.head.elementId);
    const blanks = technique.rows.reduce(
      (n, row) => n + placeholdersIn(row.text).length,
      0
    );
    setDone(l.done(technique.label, blanks));
    setTimeout(() => setDone(null), 8000);
    // Hand the keyboard back to the script, not to this control: the writer goes on typing.
    getSelectionStore(host).focusEditor?.();
    if (r.firstId) onInserted(r.firstId);
  };

  return (
    <View style={styles.root} testID='technique-menu'>
      <Text style={styles.heading}>{l.heading}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {TECHNIQUES.map(t => (
          <Pressable
            key={t.id}
            style={styles.chip}
            testID={`technique-${t.id}`}
            accessibilityLabel={t.about}
            onPress={() => insert(t.id)}
          >
            <Text style={styles.chipText}>{t.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {done ? (
        <Text
          style={styles.done}
          testID='technique-done'
          accessibilityRole='text'
        >
          {done}
        </Text>
      ) : null}
    </View>
  );
}
