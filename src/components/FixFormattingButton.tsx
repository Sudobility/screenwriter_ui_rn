import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import {
  describeFix,
  findFormatIssues,
  fixFormatting,
} from '@sudobility/screenwriter_lib';
import { useModelTick } from '../hooks/useModelTick';
import { IconButton } from './IconButton';
import { WrenchScrewdriverIcon } from '../icons';

/**
 * One tap for the formatting the writer cannot see: headings/cues/transitions recased, empty lines removed,
 * stray spaces trimmed (no AI). The count is what a tap would fix; afterwards a status line says what it did.
 * Native mirror of the web button — the web hover tooltip becomes `accessibilityLabel`; the badge shows the
 * count. `iconOnly` renders the compact wrench for the editor toolbar; otherwise a text button.
 */
export interface FixFormattingButtonProps {
  host: ScriptEditorHost;
  iconOnly?: boolean;
  /** Pre-localized label for the action (count is appended). Default `"Fix formatting"`. */
  label?: string;
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  textBtn: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  textBtnDisabled: { opacity: 0.4 },
  textBtnLabel: { fontSize: 14, color: '#111827' },
  badge: {
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: '#f59e0b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#ffffff',
    fontSize: 10,
    lineHeight: 16,
    textAlign: 'center',
  },
  done: { fontSize: 12, color: '#525252' },
});

export function FixFormattingButton({
  host,
  iconOnly,
  label = 'Fix formatting',
}: FixFormattingButtonProps) {
  useModelTick(host);
  const [done, setDone] = useState<string | null>(null);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(null), 6000);
    return () => clearTimeout(t);
  }, [done]);

  const issues = findFormatIssues(host);
  const total = issues.total;
  const fullLabel = total > 0 ? `${label} (${total})` : label;
  const run = () => setDone(describeFix(fixFormatting(host)));

  return (
    <View style={styles.root}>
      {iconOnly ? (
        <IconButton
          icon={WrenchScrewdriverIcon}
          label={fullLabel}
          disabled={total === 0}
          onPress={run}
          testID='fix-formatting'
          badge={
            total > 0 ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{total}</Text>
              </View>
            ) : undefined
          }
        />
      ) : (
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={fullLabel}
          accessibilityState={{ disabled: total === 0 }}
          disabled={total === 0}
          testID='fix-formatting'
          onPress={run}
          style={[styles.textBtn, total === 0 ? styles.textBtnDisabled : null]}
        >
          <Text style={styles.textBtnLabel}>{fullLabel}</Text>
        </Pressable>
      )}
      {done ? (
        <Text
          style={styles.done}
          accessibilityRole='text'
          testID='fix-formatting-done'
        >
          {done}
        </Text>
      ) : null}
    </View>
  );
}
