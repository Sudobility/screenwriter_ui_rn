import { useMemo } from 'react';
import { StyleSheet, Text } from 'react-native';
import { diffWords } from '@sudobility/screenwriter_lib';

/**
 * One side of a word-level before/after diff: deletions highlighted on "before", additions on "after".
 * Native mirror of the web `WordDiff` — same `diffWords` core; `<del>`/`<ins>` become tinted `<Text>` runs.
 */
export interface WordDiffProps {
  before: string;
  after: string;
  side: 'before' | 'after';
}

const styles = StyleSheet.create({
  root: { fontSize: 13, fontFamily: 'Courier', color: '#111827' },
  del: { backgroundColor: '#fee2e2', color: '#991b1b' },
  add: { backgroundColor: '#dcfce7', color: '#166534' },
});

export function WordDiff({ before, after, side }: WordDiffProps) {
  const parts = useMemo(() => diffWords(before, after), [before, after]);
  return (
    <Text style={styles.root} testID={`ai-diff-${side}`}>
      {parts.map((p, i) =>
        p.op === 'same' ? (
          <Text key={i}>{p.text}</Text>
        ) : side === 'before' && p.op === 'del' ? (
          <Text key={i} style={styles.del}>
            {p.text}
          </Text>
        ) : side === 'after' && p.op === 'add' ? (
          <Text key={i} style={styles.add}>
            {p.text}
          </Text>
        ) : null,
      )}
    </Text>
  );
}
