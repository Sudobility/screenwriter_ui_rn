import type { ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

/**
 * The chrome for a single-screen panel: a title bar (title + optional subtitle +
 * Close) over an **always-scrollable** content area — the native mirror of
 * `@sudobility/screenwriter_ui`'s `PanelFrame`. It does NOT own the sliding
 * drawer; the editor shell renders one shared drawer and swaps the active
 * panel's frame inside it.
 *
 * On web the title bar is a `building_blocks` `NavBar`; `building_blocks_rn`'s
 * NavBar is a react-navigation screen-header helper (wrong shape for an in-panel
 * bar), so this renders the bar with RN primitives.
 *
 * Presentational: `title`/`subtitle`/`closeLabel` are pre-localized strings.
 */
export interface PanelFrameProps {
  title: string;
  subtitle?: string;
  onClose(): void;
  testID?: string;
  accessibilityLabel?: string;
  /** Pre-localized label for the Close control. Defaults to `"Close"`. */
  closeLabel?: string;
  /** Extra style for the inner (scrolling) content wrapper. */
  bodyStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fafafa' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e5e7eb',
    backgroundColor: '#ffffff',
  },
  titles: { flex: 1, minWidth: 0 },
  title: { fontSize: 16, fontWeight: '600', color: '#111827' },
  subtitle: { fontSize: 12, color: '#6b7280', marginTop: 1 },
  close: {
    width: 32,
    height: 32,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closePressed: { backgroundColor: '#f1f5f9' },
  scroll: { flex: 1, minHeight: 0 },
  body: { padding: 12, gap: 16 },
});

/** heroicons `XMark` (24 outline) path. */
const X_PATH = 'M6 18 18 6M6 6l12 12';

export function PanelFrame({
  title,
  subtitle,
  onClose,
  testID,
  accessibilityLabel,
  closeLabel = 'Close',
  bodyStyle,
  children,
}: PanelFrameProps) {
  return (
    <View
      style={styles.root}
      testID={testID}
      accessibilityLabel={accessibilityLabel ?? title}
    >
      <View style={styles.bar}>
        <View style={styles.titles}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={closeLabel}
          testID='panel-close'
          onPress={onClose}
          style={({ pressed }) => [
            styles.close,
            pressed ? styles.closePressed : null,
          ]}
        >
          <Svg
            width={20}
            height={20}
            viewBox='0 0 24 24'
            fill='none'
            stroke='#6b7280'
            strokeWidth={1.5}
          >
            <Path d={X_PATH} strokeLinecap='round' strokeLinejoin='round' />
          </Svg>
        </Pressable>
      </View>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.body, bodyStyle]}
      >
        {children}
      </ScrollView>
    </View>
  );
}
