import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FormModal } from '@sudobility/components-rn';
import type { ExportFormatId } from '@sudobility/screenwriter_types';
import {
  useImportExport,
  type ExportOutcome,
} from '@sudobility/screenwriter_lib';
import { ConversionReportView } from './ConversionReportView';

const FALLBACK: { id: ExportFormatId; label: string }[] = [
  { id: 'fountain' as ExportFormatId, label: 'Fountain' },
  { id: 'fdx' as ExportFormatId, label: 'Final Draft FDX' },
  { id: 'json' as ExportFormatId, label: 'Backup (JSON)' },
];
const LABELS: Record<string, string> = {
  fountain: 'Fountain (.fountain)',
  fdx: 'Final Draft (.fdx)',
  json: 'Backup (JSON)',
};

/** The byte-sink is a platform concern on native (no browser download) — the app writes/shares the file. */
export type DownloadBytes = (
  filename: string,
  mimeType: string,
  bytes: Uint8Array
) => void;
export type DescribeError = (error: unknown) => {
  message: string;
  issues?: string[];
  code?: string;
};

const defaultDescribe: DescribeError = e => ({
  message: e instanceof Error ? e.message : String(e),
});

const styles = StyleSheet.create({
  root: { gap: 6 },
  trigger: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#ffffff',
  },
  triggerText: { fontSize: 13, color: '#111827' },
  menu: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 6,
    backgroundColor: '#ffffff',
    overflow: 'hidden',
  },
  item: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#f0f0f0',
  },
  itemFirst: { borderTopWidth: 0 },
  itemText: { fontSize: 13, color: '#111827' },
  done: { fontSize: 12, color: '#15803d' },
  error: { fontSize: 13, color: '#b91c1c' },
  dismiss: { fontSize: 12, color: '#2563eb', textDecorationLine: 'underline' },
});

/**
 * Export menu for the editor top bar. Exports the live document; a lossy conversion asks before handing the bytes to
 * the app's `onDownload`. Native mirror of the web `ExportMenu` (the browser download seam + friendly error mapping
 * are injected by the app, since neither exists in RN).
 */
export function ExportMenu({
  documentId,
  onPrint,
  onDownload,
  describeError = defaultDescribe,
}: {
  documentId: string;
  onPrint(): void;
  onDownload: DownloadBytes;
  describeError?: DescribeError;
}) {
  const { formats, exporting, exportDocument, error, clearError } =
    useImportExport();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<ExportOutcome | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const items: { id: ExportFormatId; label: string }[] =
    formats.length > 0
      ? formats
          .filter(f => f.canExport)
          .map(f => ({
            id: f.id as ExportFormatId,
            label: LABELS[f.id] ?? f.label,
          }))
      : FALLBACK.map(f => ({ ...f, label: LABELS[f.id] ?? f.label }));

  const save = (o: ExportOutcome) => {
    onDownload(o.filename, o.mimeType, o.bytes);
    setDone(`Exported ${o.filename}`);
    setPending(null);
    setTimeout(() => setDone(null), 4000);
  };

  const choose = async (id: ExportFormatId) => {
    setOpen(false);
    setDone(null);
    const out = await exportDocument(documentId, id);
    if (!out) return;
    if (out.hasLoss) setPending(out);
    else save(out);
  };

  const err = error ? describeError(error) : null;

  return (
    <View style={styles.root}>
      <Pressable
        style={styles.trigger}
        testID='export-button'
        disabled={exporting}
        onPress={() => setOpen(o => !o)}
      >
        <Text style={styles.triggerText}>
          {exporting ? 'Exporting…' : 'Export'}
        </Text>
      </Pressable>
      {open ? (
        <View style={styles.menu} testID='export-menu'>
          {items.map((i, idx) => (
            <Pressable
              key={i.id}
              style={[styles.item, idx === 0 ? styles.itemFirst : null]}
              testID={`export-${i.id}`}
              onPress={() => void choose(i.id)}
            >
              <Text style={styles.itemText}>{i.label}</Text>
            </Pressable>
          ))}
          <Pressable
            style={styles.item}
            testID='export-pdf'
            onPress={() => {
              setOpen(false);
              onPrint();
            }}
          >
            <Text style={styles.itemText}>PDF (print)</Text>
          </Pressable>
        </View>
      ) : null}
      {done ? (
        <Text style={styles.done} testID='export-done'>
          {done}
        </Text>
      ) : null}
      {err ? (
        <View testID='export-error'>
          <Text style={styles.error}>{err.message}</Text>
          <Pressable onPress={clearError}>
            <Text style={styles.dismiss}>Dismiss</Text>
          </Pressable>
        </View>
      ) : null}
      <FormModal
        visible={!!pending}
        title={
          pending
            ? `Export to ${pending.format.toUpperCase()}: some features are not kept`
            : ''
        }
        onClose={() => setPending(null)}
        actions={[
          {
            label: 'Cancel',
            onPress: () => setPending(null),
            variant: 'ghost',
          },
          ...(pending
            ? [{ label: 'Download anyway', onPress: () => save(pending) }]
            : []),
        ]}
      >
        {pending ? <ConversionReportView report={pending.report} /> : null}
      </FormModal>
    </View>
  );
}
