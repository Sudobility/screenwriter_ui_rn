import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import { runRevisionDiff, useScreenwriter } from '@sudobility/screenwriter_lib';
import { useSnapshots } from '@sudobility/screenwriter_client';
import type {
  RevisionChangeKind,
  RevisionDiffResult,
} from '@sudobility/screenwriter_types';
import { useAiActions } from '../hooks/useAiActions';
import { AiNotices } from './AiNotices';
import { AiRunButton } from './AiRunButton';
import { ChipSelect } from './ChipSelect';

const KIND_STYLE: Record<RevisionChangeKind, { bg: string; fg: string }> = {
  added: { bg: '#d1fae5', fg: '#065f46' },
  cut: { bg: '#fee2e2', fg: '#991b1b' },
  rewritten: { bg: '#fef3c7', fg: '#92400e' },
  moved: { bg: '#e0f2fe', fg: '#075985' },
  other: { bg: '#f5f5f5', fg: '#374151' },
};

/** Pre-localized copy for {@link RevisionSummarySection}; defaults match the web wording. */
export interface RevisionSummaryLabels {
  heading: string;
  blurb: string;
  noSnapshots: string;
  run: string;
  comparing: string;
  takeFirst: string;
  noContent: string;
  arcDrift: string;
  snapshotFallback: string;
}

const DEFAULT_LABELS: RevisionSummaryLabels = {
  heading: 'What changed since…',
  blurb:
    'A story-level summary of what changed between a snapshot and the current script.',
  noSnapshots:
    'Take a snapshot first (Snapshots panel), then come back to compare.',
  run: 'Summarize changes',
  comparing: 'Comparing…',
  takeFirst:
    'Take a snapshot first, then compare the current script against it.',
  noContent: 'Could not read one of the versions.',
  arcDrift: 'Arc drift',
  snapshotFallback: 'Snapshot',
};

const styles = StyleSheet.create({
  root: { gap: 8 },
  heading: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    color: '#737373',
  },
  blurb: { fontSize: 12, color: '#525252' },
  muted: { fontSize: 12, color: '#737373' },
  msg: { fontSize: 12, color: '#374151' },
  result: {
    gap: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#ffffff',
    borderRadius: 6,
    padding: 8,
  },
  summary: { fontSize: 12, color: '#111827' },
  change: {
    fontSize: 12,
    color: '#262626',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  kind: {
    fontSize: 10,
    fontWeight: '500',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 1,
    overflow: 'hidden',
    marginRight: 4,
  },
  changeTitle: { fontWeight: '500', color: '#111827', fontSize: 12 },
  detail: { color: '#525252', fontSize: 12 },
  arcHead: {
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
    color: '#737373',
  },
  arc: { fontSize: 12, color: '#262626' },
});

/**
 * What changed in the STORY since a snapshot: an AI comparison of a chosen snapshot against the current script.
 * Native mirror of the web `RevisionSummarySection`.
 */
export function RevisionSummarySection({
  documentId,
  host,
  labels,
}: {
  documentId: string;
  host: ScriptEditorHost;
  labels?: Partial<RevisionSummaryLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const sw = useScreenwriter();
  const ai = useAiActions();
  const snapshotsQ = useSnapshots(documentId);
  const [sid, setSid] = useState('');
  const [result, setResult] = useState<RevisionDiffResult | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const snapshots = useMemo(
    () =>
      [...(snapshotsQ.data?.snapshots ?? [])].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      ),
    [snapshotsQ.data]
  );
  const chosen = sid || snapshots[0]?.id || '';

  const run = async () => {
    setMessage(null);
    const snap = snapshots.find(s => s.id === chosen);
    if (!snap) {
      setMessage(l.takeFirst);
      return;
    }
    const out = await runRevisionDiff(ai, sw.client, host, snap);
    if (out.status === 'no-content') {
      setMessage(l.noContent);
      return;
    }
    if (out.status === 'ok') setResult(out.result);
  };

  return (
    <View style={styles.root} testID='ai-revision-section'>
      <Text style={styles.heading}>{l.heading}</Text>
      <Text style={styles.blurb}>{l.blurb}</Text>
      {snapshots.length === 0 ? (
        <Text style={styles.muted}>{l.noSnapshots}</Text>
      ) : (
        <>
          <ChipSelect
            options={snapshots.map(s => ({
              value: s.id,
              label: `${s.name || l.snapshotFallback} — ${new Date(s.createdAt).toLocaleString()}`,
            }))}
            value={chosen}
            onChange={setSid}
            disabled={ai.busy}
            accessibilityLabel='Snapshot to compare'
            testID='ai-revision-snapshot'
          />
          <AiRunButton
            label={l.run}
            busyLabel={l.comparing}
            busy={ai.busy}
            disabled={!ai.available}
            onPress={() => void run()}
            testID='ai-revision-button'
          />
        </>
      )}
      <AiNotices ai={ai} showTestBanner={false} />
      {message ? (
        <Text style={styles.msg} accessibilityRole='text'>
          {message}
        </Text>
      ) : null}
      {result ? (
        <View style={styles.result} testID='ai-revision-result'>
          <Text style={styles.summary} testID='ai-revision-summary'>
            {result.summary}
          </Text>
          {result.changes.length > 0
            ? result.changes.map((c, i) => (
                <Text key={i} style={styles.change} testID='ai-revision-change'>
                  <Text
                    style={[
                      styles.kind,
                      {
                        backgroundColor: KIND_STYLE[c.kind].bg,
                        color: KIND_STYLE[c.kind].fg,
                      },
                    ]}
                  >
                    {c.kind}
                  </Text>
                  <Text style={styles.changeTitle}>{c.title}</Text>
                  {c.detail ? (
                    <Text style={styles.detail}>{` — ${c.detail}`}</Text>
                  ) : null}
                </Text>
              ))
            : null}
          {result.arcs.length > 0 ? (
            <View>
              <Text style={styles.arcHead}>{l.arcDrift}</Text>
              {result.arcs.map((a, i) => (
                <Text key={i} style={styles.arc} testID='ai-revision-arc'>
                  <Text style={{ fontWeight: '500' }}>{`${a.subject}: `}</Text>
                  {a.change}
                </Text>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
