import {
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

export interface AiRunButtonProps {
  label: string;
  onPress(): void;
  /** Shown while `busy`. Defaults to an ellipsis. */
  busyLabel?: string;
  busy?: boolean;
  disabled?: boolean;
  /** `secondary` = outlined; default = filled dark primary. */
  variant?: 'primary' | 'secondary';
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

const styles = StyleSheet.create({
  base: {
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: { backgroundColor: '#171717' },
  secondary: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    backgroundColor: '#ffffff',
  },
  disabled: { opacity: 0.5 },
  primaryText: { color: '#ffffff', fontSize: 14 },
  secondaryText: { color: '#111827', fontSize: 14 },
});

/** The primary "run this AI action" button, with a busy state — shared across the AI panels. */
export function AiRunButton({
  label,
  onPress,
  busyLabel = '…',
  busy = false,
  disabled = false,
  variant = 'primary',
  testID,
  style,
}: AiRunButtonProps) {
  const off = busy || disabled;
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      testID={testID}
      onPress={onPress}
      style={[
        styles.base,
        variant === 'primary' ? styles.primary : styles.secondary,
        off ? styles.disabled : null,
        style,
      ]}
    >
      <Text
        style={
          variant === 'primary' ? styles.primaryText : styles.secondaryText
        }
      >
        {busy ? busyLabel : label}
      </Text>
    </Pressable>
  );
}
