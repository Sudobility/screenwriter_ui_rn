import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ChevronRightIcon } from '../../icons';
import { GROUP_LABEL, useFilteredGroups, type AiAction } from './actions';

/**
 * The wizard's first screen: a searchable, grouped list of AI actions. Selecting a row opens that
 * action's options screen (`onOpen`).
 */
export function AiListScreen({ onOpen }: { onOpen(action: AiAction): void }) {
  const [query, setQuery] = useState('');
  const groups = useFilteredGroups(query);

  return (
    <View style={styles.root}>
      <TextInput
        style={styles.search}
        accessibilityLabel='Search AI actions'
        placeholder='Search actions…'
        placeholderTextColor='#9ca3af'
        value={query}
        onChangeText={setQuery}
      />
      {groups.length === 0 ? (
        <Text style={styles.empty}>No actions match “{query}”.</Text>
      ) : null}
      {groups.map(({ group, actions }) => (
        <View key={group} style={styles.group}>
          <Text style={styles.groupLabel}>{GROUP_LABEL[group]}</Text>
          <View style={styles.list}>
            {actions.map(a => (
              <Pressable
                key={a.id}
                style={styles.row}
                onPress={() => onOpen(a)}
                accessibilityRole='button'
                accessibilityLabel={a.title}
              >
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle}>{a.title}</Text>
                  <Text style={styles.rowBlurb}>{a.blurb}</Text>
                </View>
                <ChevronRightIcon size={16} color='#9ca3af' />
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  search: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 6,
    backgroundColor: '#fff',
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: '#111827',
  },
  empty: { fontSize: 12, color: '#6b7280' },
  group: { gap: 4 },
  groupLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    color: '#6b7280',
  },
  list: { gap: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 6,
    backgroundColor: '#fff',
    padding: 8,
  },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 14, fontWeight: '500', color: '#111827' },
  rowBlurb: { fontSize: 12, color: '#4b5563' },
});
