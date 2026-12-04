import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type {
  DocumentSession,
  RebasedEvent,
} from '@sudobility/screenwriter_lib';
import type {
  SnapshotListResponse,
  VersionListItem,
  VersionPoint,
} from '@sudobility/screenwriter_types';

type SnapshotRow = SnapshotListResponse['snapshots'][number];

const isVersionPoint = (v: VersionListItem): v is VersionPoint =>
  !('marker' in v);
const fmt = (iso: string) => new Date(iso).toLocaleString();

const styles = StyleSheet.create({
  root: { gap: 12 },
  blurb: { fontSize: 12, color: '#737373' },
  form: { gap: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 13,
    backgroundColor: '#ffffff',
    color: '#111827',
  },
  primary: {
    alignSelf: 'flex-start',
    backgroundColor: '#171717',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  primaryText: { color: '#ffffff', fontSize: 13, fontWeight: '600' },
  error: { fontSize: 12, color: '#dc2626' },
  h3: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    color: '#737373',
    marginBottom: 2,
  },
  empty: { fontSize: 12, color: '#9ca3af' },
  card: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 6,
    padding: 8,
    backgroundColor: '#ffffff',
    gap: 2,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  name: { fontSize: 13, fontWeight: '600', color: '#111827' },
  kind: {
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: '#737373',
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 3,
    paddingHorizontal: 4,
  },
  base: { fontSize: 10, color: '#15803d' },
  sub: { fontSize: 12, color: '#737373' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  btn: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  btnText: { fontSize: 12, color: '#111827' },
  btnDark: { backgroundColor: '#171717', borderColor: '#171717' },
  btnDarkText: { color: '#ffffff' },
  confirm: {
    marginTop: 8,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fcd34d',
    borderRadius: 6,
    padding: 8,
    gap: 6,
  },
  confirmText: { fontSize: 12, color: '#713f12' },
  forkRow: { flexDirection: 'row', gap: 6, marginTop: 8, alignItems: 'center' },
  versionLine: { fontSize: 12, color: '#374151' },
});

/** Snapshots + automatic version points: freeze, open (replace content), or fork into a new document. Native mirror
 * of the web `SnapshotsPanel` (the open-confirm is already inline UI, not `window.confirm`). */
export function SnapshotsPanel({
  session,
  onForked,
  rebasedTick,
}: {
  session: DocumentSession;
  onForked(documentId: string): void;
  rebasedTick: RebasedEvent | null;
}) {
  const [list, setList] = useState<SnapshotListResponse | null>(null);
  const [versions, setVersions] = useState<VersionPoint[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [confirmOpen, setConfirmOpen] = useState<string | null>(null);
  const [forking, setForking] = useState<string | null>(null);
  const [forkTitle, setForkTitle] = useState('');

  const refresh = useCallback(async () => {
    try {
      const [snaps, vers] = await Promise.all([
        session.listSnapshots({ includeAutomatic: true }),
        session.listVersions(),
      ]);
      setList(snaps);
      setVersions((vers.data ?? []).filter(isVersionPoint));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [session]);

  useEffect(() => {
    void refresh();
  }, [refresh, rebasedTick]);

  const guard = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    void guard(async () => {
      await session.createSnapshot(name.trim(), note.trim() || undefined);
      setName('');
      setNote('');
      await refresh();
    });

  const byId = new Map((list?.snapshots ?? []).map(s => [s.id, s]));
  const manual = (list?.snapshots ?? []).filter(s => s.kind === 'manual');
  const auto = (list?.snapshots ?? []).filter(s => s.kind === 'auto');

  const Row = ({ s }: { s: SnapshotRow }) => (
    <View style={styles.card} testID='snapshot-row'>
      <View style={styles.cardHead}>
        <Text style={styles.name}>{s.name}</Text>
        <Text style={styles.kind}>
          {s.kind === 'auto'
            ? `auto${s.autoReason ? `: ${s.autoReason}` : ''}`
            : 'manual'}
        </Text>
        {list?.liveParentSnapshotId === s.id ? (
          <Text style={styles.base}>current base</Text>
        ) : null}
      </View>
      {s.note ? <Text style={styles.sub}>{s.note}</Text> : null}
      <Text style={styles.sub}>
        {fmt(s.createdAt)}
        {s.parentId
          ? ` — from ${byId.get(s.parentId)?.name ?? 'earlier snapshot'}`
          : ''}
      </Text>
      {confirmOpen === s.id ? (
        <View style={styles.confirm}>
          <Text style={styles.confirmText}>
            Replace the current document content with this snapshot? Your
            current state is saved automatically first.
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable
              style={[styles.btn, styles.btnDark]}
              disabled={busy}
              onPress={() =>
                void guard(async () => {
                  await session.openSnapshot(s.id);
                  setConfirmOpen(null);
                  await refresh();
                })
              }
            >
              <Text style={[styles.btnText, styles.btnDarkText]}>
                Replace content
              </Text>
            </Pressable>
            <Pressable style={styles.btn} onPress={() => setConfirmOpen(null)}>
              <Text style={styles.btnText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      ) : forking === s.id ? (
        <View style={styles.forkRow}>
          <TextInput
            accessibilityLabel='Fork title'
            autoFocus
            value={forkTitle}
            onChangeText={setForkTitle}
            style={[styles.input, { flex: 1 }]}
          />
          <Pressable
            style={styles.btn}
            disabled={busy || !forkTitle.trim()}
            onPress={() =>
              void guard(async () => {
                const doc = await session.forkSnapshot(s.id, forkTitle.trim());
                setForking(null);
                onForked(doc.id);
              })
            }
          >
            <Text style={styles.btnText}>Create fork</Text>
          </Pressable>
          <Pressable style={styles.btn} onPress={() => setForking(null)}>
            <Text style={styles.btnText}>Cancel</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.actions}>
          <Pressable
            style={styles.btn}
            onPress={() => {
              setForking(null);
              setConfirmOpen(s.id);
            }}
          >
            <Text style={styles.btnText}>Open</Text>
          </Pressable>
          <Pressable
            style={styles.btn}
            onPress={() => {
              setConfirmOpen(null);
              setForkTitle(
                `${session.detail?.title ?? 'Untitled'} - ${s.name}`
              );
              setForking(s.id);
            }}
          >
            <Text style={styles.btnText}>Fork</Text>
          </Pressable>
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.root} testID='snapshots-panel'>
      <Text style={styles.blurb}>
        A snapshot freezes the script as it is now. Open one to go back to it,
        or fork one to try a different branch in a new document.
      </Text>
      <View style={styles.form}>
        <TextInput
          accessibilityLabel='Snapshot name'
          value={name}
          onChangeText={setName}
          placeholder='Snapshot name'
          placeholderTextColor='#9ca3af'
          style={styles.input}
        />
        <TextInput
          accessibilityLabel='Snapshot note'
          value={note}
          onChangeText={setNote}
          placeholder='Note (optional)'
          placeholderTextColor='#9ca3af'
          style={styles.input}
        />
        <Pressable
          style={[
            styles.primary,
            busy || !name.trim() ? { opacity: 0.5 } : null,
          ]}
          disabled={busy || !name.trim()}
          onPress={save}
        >
          <Text style={styles.primaryText}>Save snapshot</Text>
        </Pressable>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View>
        <Text style={styles.h3}>Your snapshots</Text>
        {manual.length === 0 ? (
          <Text style={styles.empty}>None yet.</Text>
        ) : (
          manual.map(s => <Row key={s.id} s={s} />)
        )}
      </View>
      {auto.length > 0 ? (
        <View>
          <Text style={styles.h3}>Automatic snapshots</Text>
          {auto.map(s => (
            <Row key={s.id} s={s} />
          ))}
        </View>
      ) : null}
      <View>
        <Text style={styles.h3}>Automatic version points</Text>
        {versions.length === 0 ? (
          <Text style={styles.empty}>
            None yet (one is recorded every few minutes while you edit).
          </Text>
        ) : (
          <View testID='version-list' style={{ gap: 2 }}>
            {versions.map(v => (
              <Text key={v.id} style={styles.versionLine}>
                {fmt(v.createdAt)} — {v.reason} — {v.stats.words} words
              </Text>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}
