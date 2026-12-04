import type { ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

/**
 * A compact, square icon-only toolbar button — the native mirror of
 * `@sudobility/screenwriter_ui`'s `IconButton`. RN has no hover tooltip, so the
 * web `label` (shown as a tooltip) becomes the `accessibilityLabel`. Pass
 * `active` for toggles (adds `accessibilityState.selected` + the active style);
 * omit it for plain actions. `badge` renders a small corner badge (e.g. a count).
 *
 * Presentational: `label` is a pre-localized string supplied by the consumer.
 * The icon is a render function so the app supplies its own icon set (e.g.
 * `react-native-svg`-based), coloured/sized to match the button state.
 */
export interface IconButtonProps {
  /** Renders the icon at the given size + colour (e.g. a react-native-svg glyph). */
  icon: (props: { size: number; color: string }) => ReactNode;
  /** Pre-localized accessibility label (there is no hover tooltip on native). */
  label: string;
  onPress(): void;
  active?: boolean;
  /** Background colour when `active`. Defaults to the dark toolbar fill. */
  activeColor?: string;
  /** Icon colour when `active`. Defaults to white. */
  activeTint?: string;
  /** Icon colour when idle. */
  tint?: string;
  disabled?: boolean;
  testID?: string;
  badge?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

const SIZE = 36;
const ICON = 20;

const styles = StyleSheet.create({
  base: {
    width: SIZE,
    height: SIZE,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { backgroundColor: '#f1f5f9' },
  disabled: { opacity: 0.4 },
  badge: { position: 'absolute', top: 2, right: 2 },
});

export function IconButton({
  icon,
  label,
  onPress,
  active = false,
  activeColor = '#262626',
  activeTint = '#ffffff',
  tint = '#404040',
  disabled = false,
  testID,
  badge,
  style,
}: IconButtonProps) {
  const color = active ? activeTint : tint;
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      accessibilityState={{ selected: active, disabled }}
      disabled={disabled}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        active ? { backgroundColor: activeColor } : null,
        pressed && !active ? styles.pressed : null,
        disabled ? styles.disabled : null,
        style,
      ]}
    >
      {icon({ size: ICON, color })}
      {badge != null ? <View style={styles.badge}>{badge}</View> : null}
    </Pressable>
  );
}
