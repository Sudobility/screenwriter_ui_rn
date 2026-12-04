import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  btn: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    backgroundColor: '#ffffff',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  btnDisabled: { opacity: 0.4 },
  btnText: { fontSize: 13, color: '#111827' },
  error: { fontSize: 13, color: '#dc2626' },
});

/**
 * A button that picks an image and hands its PNG data URL to `onUpload` — the native mirror of the web
 * `ImageUploadButton`. The browser `<input type=file>` + `fileToPngDataUrl` are replaced by an injected
 * `pickImage()` that the app implements with a native image picker and returns a PNG `data:` URL (or `null`
 * if the user cancels). The component owns only the button + progress + error; no file/byte work.
 */
export function ImageUploadButton({
  label,
  pickImage,
  onUpload,
  disabled,
  busyLabel = 'Uploading…',
  errorLabel = 'Could not upload the image.',
}: {
  label: string;
  pickImage(): Promise<string | null>;
  onUpload(dataUrl: string): Promise<void> | void;
  disabled?: boolean;
  busyLabel?: string;
  errorLabel?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async () => {
    setError(null);
    let dataUrl: string | null = null;
    try {
      dataUrl = await pickImage();
    } catch {
      setError(errorLabel);
      return;
    }
    if (!dataUrl) return;
    setBusy(true);
    try {
      await onUpload(dataUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : errorLabel);
    } finally {
      setBusy(false);
    }
  };

  const isDisabled = disabled || busy;
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole='button'
        accessibilityLabel={label}
        disabled={isDisabled}
        onPress={() => void pick()}
        style={[styles.btn, isDisabled ? styles.btnDisabled : null]}
      >
        <Text style={styles.btnText}>{busy ? busyLabel : label}</Text>
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}
