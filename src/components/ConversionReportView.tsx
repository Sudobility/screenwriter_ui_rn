import { StyleSheet, Text, View } from 'react-native';
import type { ConversionReport } from '@sudobility/screenwriter_types';

/** Pre-localized copy for {@link ConversionReportView}; defaults match the web wording. */
export interface ConversionReportLabels {
  lost: (n: number) => string;
  warnings: (n: number) => string;
  notes: (n: number) => string;
  errors: (n: number) => string;
  stats: (elements: number, scenes: number) => string;
  lossBanner: string;
  clean: string;
  groupErrors: string;
  groupLoss: string;
  groupWarn: string;
  groupInfo: string;
}

const DEFAULT_LABELS: ConversionReportLabels = {
  lost: n => `${n} lost`,
  warnings: n => `${n} warnings`,
  notes: n => `${n} notes`,
  errors: n => `${n} errors`,
  stats: (e, s) => ` (${e} elements, ${s} scenes)`,
  lossBanner:
    'Some features did not survive this conversion. Review the list below.',
  clean: 'Nothing to report: the conversion was clean.',
  groupErrors: 'Errors',
  groupLoss: 'Lost (did not survive the conversion)',
  groupWarn: 'Warnings',
  groupInfo: 'Notes',
};

type Severity = 'error' | 'loss' | 'warn' | 'info';

const styles = StyleSheet.create({
  root: { gap: 8 },
  summary: {
    fontSize: 14,
    color: '#374151',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  summaryText: { fontSize: 14, color: '#374151' },
  lossStrong: { fontWeight: '600', color: '#b91c1c' },
  warnStrong: { fontWeight: '600', color: '#b45309' },
  statsText: { color: '#6b7280' },
  banner: { fontSize: 14, fontWeight: '600', color: '#b91c1c' },
  cleanText: { fontSize: 14, color: '#6b7280' },
  group: { borderWidth: 1, borderRadius: 6, padding: 8, gap: 4 },
  groupTitle: { fontSize: 14, fontWeight: '600' },
  item: { fontSize: 14 },
  dim: { opacity: 0.6 },
});

const TONE: Record<Severity, { border: string; bg: string; text: string }> = {
  error: { border: '#f87171', bg: '#fef2f2', text: '#7f1d1d' },
  loss: { border: '#fca5a5', bg: '#fef2f2', text: '#7f1d1d' },
  warn: { border: '#fcd34d', bg: '#fffbeb', text: '#78350f' },
  info: { border: '#e5e7eb', bg: '#fafafa', text: '#404040' },
};

/**
 * Conversion report grouped by severity, with counts. Lost features are the loudest thing in it.
 * Native mirror of the web `ConversionReportView`; copy injectable via `labels`.
 */
export function ConversionReportView({
  report,
  labels,
}: {
  report: ConversionReport;
  labels?: Partial<ConversionReportLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const s = report.summary;
  const lossy = s.loss + s.error > 0;
  const groups: { severity: Severity; title: string }[] = [
    { severity: 'error', title: l.groupErrors },
    { severity: 'loss', title: l.groupLoss },
    { severity: 'warn', title: l.groupWarn },
    { severity: 'info', title: l.groupInfo },
  ];
  return (
    <View style={styles.root} testID='conversion-report'>
      <Text style={styles.summaryText} testID='report-summary'>
        <Text style={s.loss > 0 ? styles.lossStrong : undefined}>
          {l.lost(s.loss)}
        </Text>
        {' - '}
        <Text style={s.warn > 0 ? styles.warnStrong : undefined}>
          {l.warnings(s.warn)}
        </Text>
        {' - '}
        {l.notes(s.info)}
        {s.error > 0 ? (
          <Text style={styles.lossStrong}> - {l.errors(s.error)}</Text>
        ) : null}
        <Text style={styles.statsText}>
          {l.stats(report.stats.elements, report.stats.scenes)}
        </Text>
      </Text>
      {lossy ? (
        <Text
          style={styles.banner}
          accessibilityRole='alert'
          testID='loss-banner'
        >
          {l.lossBanner}
        </Text>
      ) : null}
      {report.diagnostics.length === 0 ? (
        <Text style={styles.cleanText}>{l.clean}</Text>
      ) : null}
      {groups.map(g => {
        const items = report.diagnostics.filter(d => d.severity === g.severity);
        if (items.length === 0) return null;
        const tone = TONE[g.severity];
        return (
          <View
            key={g.severity}
            style={[
              styles.group,
              { borderColor: tone.border, backgroundColor: tone.bg },
            ]}
            testID={`report-${g.severity}`}
          >
            <Text style={[styles.groupTitle, { color: tone.text }]}>
              {g.title} ({items.length})
            </Text>
            {items.map((d, i) => (
              <Text
                key={`${d.code}-${i}`}
                style={[styles.item, { color: tone.text }]}
              >
                {'• '}
                {d.message}
                {d.count > 1 ? (
                  <Text style={styles.dim}> (x{d.count})</Text>
                ) : null}
                <Text style={styles.dim}> [{d.feature}]</Text>
              </Text>
            ))}
          </View>
        );
      })}
    </View>
  );
}
