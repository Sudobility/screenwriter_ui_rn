import {
  ScrollView,
  StyleSheet,
  Text,
  Pressable,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

/** One selectable option. A bare string is shorthand for `{ value, label: value }`. */
export type ChipOption = string | { value: string; label: string };

export interface ChipSelectProps {
  options: readonly ChipOption[];
  value: string;
  onChange(value: string): void;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  chip: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#ffffff',
  },
  chipSelected: { backgroundColor: '#171717', borderColor: '#171717' },
  chipDisabled: { opacity: 0.4 },
  label: { fontSize: 13, color: '#374151' },
  labelSelected: { color: '#ffffff' },
});

const opt = (o: ChipOption) =>
  typeof o === 'string' ? { value: o, label: o } : o;

/**
 * A horizontal, scrollable row of option chips — the native stand-in for the web design-system `Select` used
 * across the AI panels. Touch-first (no dropdown), so every choice is one tap. Presentational: option labels are
 * pre-localized by the caller.
 */
export function ChipSelect({
  options,
  value,
  onChange,
  disabled,
  accessibilityLabel,
  testID,
  style,
}: ChipSelectProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={style}
    >
      {options.map(o => {
        const { value: v, label } = opt(o);
        const selected = v === value;
        return (
          <Pressable
            key={v}
            accessibilityRole='button'
            accessibilityState={{ selected, disabled: !!disabled }}
            disabled={disabled}
            onPress={() => onChange(v)}
            style={[
              styles.chip,
              selected ? styles.chipSelected : null,
              disabled ? styles.chipDisabled : null,
            ]}
          >
            <Text
              style={[styles.label, selected ? styles.labelSelected : null]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
