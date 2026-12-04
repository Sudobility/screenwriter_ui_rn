import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import type { ClipboardText, useAi } from '@sudobility/screenwriter_lib';
import type {
  AiNote,
  CoverageReport,
  Suggestion,
} from '@sudobility/screenwriter_types';
import { WordDiff as Diff } from '../WordDiff';
import { NoteFixes } from '../NoteFixes';
import { AiRunButton } from '../AiRunButton';
import { CheckCircleIcon, CheckIcon, XMarkIcon } from '../../icons';

export type AiHook = ReturnType<typeof useAi>;

/** The live context every wizard screen/action reads. Rebuilt on each AiWizard render so AI state is fresh. */
export interface AiWizardCtx {
  documentId: string;
  host: ScriptEditorHost;
  ai: AiHook;
  scene: { id: string; heading: string } | null;
  onJumpTo(sceneId: string): void;
  /** Open a scene's storyboard in the detail pane (used by the Generate-storyboard result link). */
  onViewStoryboard(sceneId: string): void;
  /** Reads the device clipboard (forwarded to Smart paste); app injects it. */
  readClipboard?: () => Promise<ClipboardText>;
}

export const VERDICT: Record<CoverageReport['verdict'], string> = {
  recommend: 'Recommend',
  consider: 'Consider',
  pass: 'Pass',
};

const SEVERITY_TONE: Record<AiNote['severity'], { bg: string; fg: string }> = {
  praise: { bg: '#dcfce7', fg: '#166534' },
  minor: { bg: '#f5f5f5', fg: '#404040' },
  moderate: { bg: '#fef3c7', fg: '#92400e' },
  major: { bg: '#fee2e2', fg: '#991b1b' },
};

const styles = StyleSheet.create({
  gap2: { gap: 8 },
  gap3: { gap: 12 },
  noteHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  noteTitle: { fontSize: 13, fontWeight: '600', color: '#111827' },
  sevTag: {
    fontSize: 10,
    textTransform: 'uppercase',
    borderRadius: 3,
    paddingHorizontal: 4,
    paddingVertical: 1,
    overflow: 'hidden',
  },
  catTag: { fontSize: 10, textTransform: 'uppercase', color: '#6b7280' },
  noteBody: { fontSize: 12, color: '#374151', marginTop: 2 },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    color: '#6b7280',
    marginBottom: 4,
  },
  scopeText: { fontSize: 12, fontWeight: '500', color: '#111827' },
  metaText: { fontSize: 11, color: '#6b7280' },
  logline: { fontSize: 14, fontStyle: 'italic', color: '#111827' },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
  },
  verdict: {
    fontSize: 12,
    fontWeight: '600',
    borderWidth: 1,
    borderColor: '#9ca3af',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  genre: {
    fontSize: 11,
    backgroundColor: '#e5e7eb',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  summary: { fontSize: 14, color: '#111827' },
  card: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 6,
    backgroundColor: '#fff',
    padding: 8,
  },
  sceneHeading: {
    fontSize: 12,
    fontWeight: '600',
    textDecorationLine: 'underline',
    color: '#374151',
  },
  suggCard: {
    borderWidth: 1,
    borderRadius: 6,
    backgroundColor: '#fff',
    padding: 8,
    gap: 4,
  },
  stale: { borderColor: '#fbbf24' },
  notStale: { borderColor: '#e5e7eb' },
  stateText: { fontSize: 12 },
  dim: { fontSize: 10, textTransform: 'uppercase', color: '#6b7280' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: '#9ca3af',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: '#171717', borderColor: '#171717' },
  alert: {
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fbbf24',
    borderRadius: 6,
    padding: 8,
  },
  alertText: { fontSize: 13, color: '#78350f' },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  iconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    backgroundColor: '#fff',
  },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  spinner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#9ca3af',
    borderTopColor: 'transparent',
  },
});

function Checkbox({
  checked,
  onToggle,
  label,
}: {
  checked: boolean;
  onToggle(): void;
  label: string;
}) {
  return (
    <Pressable
      style={styles.checkRow}
      onPress={onToggle}
      accessibilityRole='checkbox'
      accessibilityState={{ checked }}
      accessibilityLabel={label}
    >
      <View style={[styles.checkbox, checked ? styles.checkboxOn : null]}>
        {checked ? <CheckIcon size={12} color='#fff' /> : null}
      </View>
      <Text style={styles.stateText}>
        {checked ? 'Selected' : 'Not selected'}
      </Text>
    </Pressable>
  );
}

export function NoteBody({ note }: { note: AiNote }) {
  const tone = SEVERITY_TONE[note.severity];
  return (
    <View>
      <View style={styles.noteHead}>
        <Text style={styles.noteTitle}>{note.title}</Text>
        <Text
          style={[styles.sevTag, { backgroundColor: tone.bg, color: tone.fg }]}
        >
          {note.severity}
        </Text>
        <Text style={styles.catTag}>{note.category}</Text>
      </View>
      <Text style={styles.noteBody}>{note.body}</Text>
    </View>
  );
}

export function ReportView({
  report,
  createdAt,
  host,
  onJumpTo,
}: {
  report: CoverageReport;
  createdAt: string | null;
  host: ScriptEditorHost;
  onJumpTo(sceneId: string): void;
}) {
  return (
    <View style={styles.gap3}>
      <Text style={styles.scopeText}>
        {report.scope?.kind === 'scene'
          ? `Review of one scene: ${report.scope.heading || '(untitled scene)'}`
          : 'Review of the complete script'}
      </Text>
      {createdAt ? (
        <Text style={styles.metaText}>
          Last review: {new Date(createdAt).toLocaleString()}
        </Text>
      ) : null}
      {report.logline ? (
        <Text style={styles.logline}>{report.logline}</Text>
      ) : null}
      <View style={styles.chipRow}>
        <Text style={styles.verdict}>{VERDICT[report.verdict]}</Text>
        {report.genre.map(g => (
          <Text key={g} style={styles.genre}>
            {g}
          </Text>
        ))}
      </View>
      {report.verdictRationale ? (
        <Text style={styles.noteBody}>{report.verdictRationale}</Text>
      ) : null}
      <View>
        <Text style={styles.sectionLabel}>Summary</Text>
        <Text style={styles.summary}>{report.summary}</Text>
      </View>
      {report.strengths.length > 0 ? (
        <View>
          <Text style={styles.sectionLabel}>Strengths</Text>
          <View style={styles.gap2}>
            {report.strengths.map(n => (
              <View key={n.id} style={styles.card}>
                <NoteBody note={n} />
              </View>
            ))}
          </View>
        </View>
      ) : null}
      {report.weaknesses.length > 0 ? (
        <View>
          <Text style={styles.sectionLabel}>Weaknesses</Text>
          <View style={styles.gap2}>
            {report.weaknesses.map(n => (
              <View key={n.id} style={styles.card}>
                <NoteBody note={n} />
                <NoteFixes host={host} note={n} onJumpTo={onJumpTo} />
              </View>
            ))}
          </View>
        </View>
      ) : null}
      {report.notesByScene.length > 0 ? (
        <View>
          <Text style={styles.sectionLabel}>Notes by scene</Text>
          <View style={styles.gap3}>
            {report.notesByScene.map(g => (
              <View key={g.sceneId}>
                <Pressable onPress={() => onJumpTo(g.sceneId)}>
                  <Text style={styles.sceneHeading}>
                    {g.heading || 'Scene'}
                  </Text>
                </Pressable>
                <View style={[styles.gap2, { marginTop: 4 }]}>
                  {g.notes.map(n => (
                    <View key={n.id}>
                      <Pressable
                        style={styles.card}
                        onPress={() =>
                          onJumpTo(n.anchors[0]?.sceneId ?? g.sceneId)
                        }
                      >
                        <NoteBody note={n} />
                      </Pressable>
                      <NoteFixes
                        host={host}
                        note={n}
                        sceneId={g.sceneId}
                        onJumpTo={onJumpTo}
                      />
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

function SuggestionCard({
  s,
  checked,
  onToggle,
  stale,
}: {
  s: Suggestion;
  checked: boolean;
  onToggle(): void;
  stale: boolean;
}) {
  const decided = s.status === 'accepted' || s.status === 'rejected';
  return (
    <View style={[styles.suggCard, stale ? styles.stale : styles.notStale]}>
      {decided || stale ? (
        <Text style={styles.stateText}>
          {stale
            ? 'Out of date: this line changed'
            : s.status === 'accepted'
              ? 'Accepted: already in your script'
              : 'Rejected'}
        </Text>
      ) : (
        <Checkbox
          checked={checked}
          onToggle={onToggle}
          label='Select suggestion'
        />
      )}
      <Text style={styles.dim}>Before</Text>
      <Diff before={s.before} after={s.after} side='before' />
      <Text style={styles.dim}>After</Text>
      <Diff before={s.before} after={s.after} side='after' />
      {s.rationale ? (
        <Text style={[styles.noteBody, { fontStyle: 'italic' }]}>
          {s.rationale}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * The accept/reject review of a polish/trim suggestion set. Shared by Polish and Trim — both produce
 * `ai.suggestionSet`. `onRerun` re-runs the producing action (shown in the stale notice).
 */
export function SuggestionReview({
  ctx,
  onRerun,
  canRerun,
}: {
  ctx: AiWizardCtx;
  onRerun(): void;
  canRerun: boolean;
}) {
  const { ai } = ctx;
  const set = ai.suggestionSet;
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const setId = set?.id;
  useEffect(() => setUnticked(new Set()), [setId]);
  const [staleNotice, setStaleNotice] = useState(false);
  useEffect(() => setStaleNotice(false), [setId]);

  if (!set) return null;

  const staleIds = new Set(ai.staleSuggestionIds);
  const isDecided = (s: Suggestion) =>
    s.status === 'accepted' || s.status === 'rejected';
  const pending = set.suggestions.filter(
    s => s.status === 'pending' && !staleIds.has(s.id)
  );
  const chosen = pending.filter(s => !unticked.has(s.id)).map(s => s.id);
  const openList = set.suggestions.filter(s => !isDecided(s));
  const decidedList = set.suggestions.filter(isDecided);
  const anyStale =
    staleIds.size > 0 || set.suggestions.some(s => s.status === 'stale');

  const acceptSome = async (ids: string[]) => {
    if (ids.length === 0) return;
    const r = await ai.accept(ids);
    if (!r.ok && r.reason === 'stale') setStaleNotice(true);
  };
  const acceptAll = async () => {
    const r = await ai.acceptAll();
    if (!r.ok && r.reason === 'stale') setStaleNotice(true);
  };

  return (
    <View style={styles.gap2}>
      {staleNotice || anyStale ? (
        <View style={styles.alert}>
          <Text style={styles.alertText}>
            The script changed since these suggestions were made. The
            out-of-date ones are marked and were not applied; you can accept the
            rest or run it again.
          </Text>
          <View style={{ marginTop: 4 }}>
            <AiRunButton
              label='Run again'
              variant='secondary'
              disabled={ai.busy || !canRerun}
              onPress={onRerun}
            />
          </View>
        </View>
      ) : null}
      {openList.length > 0 ? (
        <View style={styles.gap2}>
          {openList.map(s => (
            <SuggestionCard
              key={s.id}
              s={s}
              stale={staleIds.has(s.id) || s.status === 'stale'}
              checked={s.status === 'pending' && !unticked.has(s.id)}
              onToggle={() =>
                setUnticked(u => {
                  const n = new Set(u);
                  if (!n.delete(s.id)) n.add(s.id);
                  return n;
                })
              }
            />
          ))}
        </View>
      ) : (
        <Text style={styles.noteBody}>
          Every suggestion has been decided. Run it again for new ones.
        </Text>
      )}
      {pending.length > 0 ? (
        <View style={styles.actionRow}>
          <Pressable
            style={[
              styles.iconBtn,
              { backgroundColor: '#171717', borderColor: '#171717' },
            ]}
            accessibilityLabel='Accept selected'
            disabled={ai.deciding || chosen.length === 0}
            onPress={() => void acceptSome(chosen)}
          >
            <CheckIcon size={16} color='#fff' />
            <Text style={{ color: '#fff', fontSize: 13 }}>{chosen.length}</Text>
          </Pressable>
          <Pressable
            style={styles.iconBtn}
            accessibilityLabel='Accept all'
            disabled={ai.deciding || pending.length === 0}
            onPress={() => void acceptAll()}
          >
            <CheckCircleIcon size={16} color='#404040' />
          </Pressable>
          <Pressable
            style={styles.iconBtn}
            accessibilityLabel='Reject'
            disabled={ai.deciding || pending.length === 0}
            onPress={() => void ai.reject()}
          >
            <XMarkIcon size={16} color='#404040' />
          </Pressable>
        </View>
      ) : null}
      {decidedList.length > 0 ? (
        <View style={styles.gap2}>
          <Text style={styles.metaText}>
            Already decided ({decidedList.length}): {set.counts.accepted}{' '}
            accepted, {set.counts.rejected} rejected
          </Text>
          {decidedList.map(s => (
            <SuggestionCard
              key={s.id}
              s={s}
              stale={false}
              checked={false}
              onToggle={() => {}}
            />
          ))}
        </View>
      ) : null}
      <Text style={styles.metaText}>
        {set.counts.accepted} accepted, {set.counts.rejected} rejected,{' '}
        {set.counts.pending} pending
        {set.counts.stale > 0 ? `, ${set.counts.stale} out of date` : ''}
      </Text>
    </View>
  );
}

export function Progress({ ai }: { ai: AiHook }) {
  const p = ai.job?.progress;
  return (
    <View style={styles.progress}>
      <View style={styles.spinner} />
      <Text style={styles.metaText}>
        {p ? `${p.stage} (${p.done}/${p.total})` : 'Working...'}
      </Text>
      <View style={{ marginLeft: 'auto' }}>
        <AiRunButton
          label='Cancel'
          variant='secondary'
          onPress={() => void ai.cancel()}
        />
      </View>
    </View>
  );
}
