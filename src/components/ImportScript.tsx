import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FormModal } from '@sudobility/components-rn';
import {
  useImportExport,
  type ImportOutcome,
} from '@sudobility/screenwriter_lib';
import { ConversionReportView } from './ConversionReportView';
import type { DescribeError } from './ExportMenu';

/** A file the app's native picker returned (the bytes work can't run in RN). */
export interface PickedFile {
  name: string;
  bytes: Uint8Array;
}
export type PickTextFile = () => Promise<PickedFile | null>;

const defaultDescribe: DescribeError = e => ({
  message: e instanceof Error ? e.message : String(e),
});

const styles = StyleSheet.create({
  root: { gap: 12 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  button: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#ffffff',
  },
  buttonText: { fontSize: 13, color: '#111827' },
  hint: { fontSize: 12, color: '#9ca3af' },
  errorBox: {
    borderWidth: 1,
    borderColor: '#fca5a5',
    backgroundColor: '#fef2f2',
    borderRadius: 6,
    padding: 12,
    gap: 4,
  },
  errorText: { fontSize: 13, color: '#7f1d1d' },
  issue: { fontSize: 12, color: '#7f1d1d' },
  dismiss: { fontSize: 12, color: '#2563eb', textDecorationLine: 'underline' },
  resultLine: { fontSize: 13, color: '#111827' },
  bold: { fontWeight: '600' },
});

/**
 * "Import script" button + results dialog. Native mirror of the web `ImportScript`: the web `<input type=file>` +
 * drag/drop is replaced by an injected `pickTextFile()` (the app uses a native document picker), and the
 * react-router navigate becomes an injected `onOpenDocument`. The parse/detect stays server-side in the lib.
 * `children` is rendered below the button (the documents list).
 */
export function ImportScript({
  projectId,
  children,
  pickTextFile,
  onOpenDocument,
  describeError = defaultDescribe,
}: {
  projectId: string;
  children?: ReactNode;
  pickTextFile: PickTextFile;
  onOpenDocument(documentId: string): void;
  describeError?: DescribeError;
}) {
  const { importing, importScript, error, clearError } = useImportExport();
  const [result, setResult] = useState<ImportOutcome | null>(null);

  const run = async () => {
    const file = await pickTextFile();
    if (!file) return;
    setResult(null);
    const out = await importScript(projectId, {
      filename: file.name,
      bytes: file.bytes,
    });
    if (out) setResult(out);
  };

  const err = error ? describeError(error) : null;

  return (
    <View style={styles.root} testID='import-dropzone'>
      <View style={styles.bar}>
        <Pressable
          style={styles.button}
          testID='import-button'
          disabled={importing}
          onPress={() => void run()}
        >
          <Text style={styles.buttonText}>
            {importing ? 'Importing…' : 'Import script'}
          </Text>
        </Pressable>
      </View>
      {err ? (
        <View style={styles.errorBox} testID='import-error'>
          <Text style={styles.errorText}>{err.message}</Text>
          {(err.issues ?? []).map((i, k) => (
            <Text key={k} style={styles.issue}>
              • {i}
            </Text>
          ))}
          <Pressable onPress={clearError}>
            <Text style={styles.dismiss}>Dismiss</Text>
          </Pressable>
        </View>
      ) : null}
      {children}
      <FormModal
        visible={!!result}
        title='Import results'
        onClose={() => setResult(null)}
        actions={[
          {
            label: 'Stay here',
            onPress: () => setResult(null),
            variant: 'ghost',
          },
          ...(result
            ? [
                {
                  label: 'Open document',
                  onPress: () => onOpenDocument(result.document.id),
                },
              ]
            : []),
        ]}
      >
        {result ? (
          <View style={{ gap: 6 }}>
            <Text style={styles.resultLine}>
              Detected format: <Text style={styles.bold}>{result.format}</Text>
            </Text>
            <Text style={styles.resultLine}>
              Document: <Text style={styles.bold}>{result.document.title}</Text>
            </Text>
            <ConversionReportView report={result.report} />
          </View>
        ) : null}
      </FormModal>
    </View>
  );
}
