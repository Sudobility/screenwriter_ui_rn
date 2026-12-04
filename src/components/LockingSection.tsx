import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { resolveStyle } from '@sudobility/writing_core';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';

/** Pre-localized copy for {@link LockingSection}; defaults match the web wording. */
export interface LockingSectionLabels {
  heading: string;
  scenesLockedAt: (whenText: string) => string;
  scenesNotLocked: string;
  lockScenes: string;
  relockScenes: string;
  unlockScenes: string;
  pagesLockedAt: (whenText: string, count: number) => string;
  pagesNotLocked: string;
  lockPages: string;
  lockAPages: string;
  unlockPages: string;
  pagesHelp: string;
  confirmTitleLock: string;
  confirmTitleRelock: string;
  confirmBodyLock: string;
  confirmBodyRelock: string;
  cancel: string;
  errorRun: (id: string) => string;
}

const DEFAULT_LABELS: LockingSectionLabels = {
  heading: 'Locking',
  scenesLockedAt: w => `Scene numbers locked at ${w}`,
  scenesNotLocked: 'Scene numbers are not locked',
  lockScenes: 'Lock scene numbers',
  relockScenes: 'Relock scene numbers',
  unlockScenes: 'Unlock scene numbers',
  pagesLockedAt: (w, c) => `Pages locked at ${w} (${c} locked)`,
  pagesNotLocked: 'Pages are not locked',
  lockPages: 'Lock pages',
  lockAPages: 'Lock A pages',
  unlockPages: 'Unlock pages',
  pagesHelp:
    'Locked pages keep their numbers: text that grows past a page spills onto A pages (12A), and pages that shrink stay short.',
  confirmTitleLock: 'Lock pages?',
  confirmTitleRelock: 'Lock the A pages?',
  confirmBodyLock:
    'The current page breaks and page numbers are frozen. Later edits will not move them; extra text goes onto A pages.',
  confirmBodyRelock:
    'Every A page becomes a locked page with its current number.',
  cancel: 'Cancel',
  errorRun: id => `Could not run ${id}.`,
};

const when = (ms: number | null) => (ms ? new Date(ms).toLocaleString() : '');

const styles = StyleSheet.create({
  root: { gap: 8 },
  heading: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    color: '#737373',
  },
  block: { gap: 4 },
  status: { fontSize: 14, color: '#111827' },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  btn: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: '#ffffff',
  },
  btnDisabled: { opacity: 0.4 },
  btnText: { fontSize: 14, color: '#111827' },
  help: { fontSize: 12, color: '#525252' },
  error: { fontSize: 12, color: '#dc2626' },
  confirm: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 6,
    padding: 12,
    backgroundColor: '#ffffff',
    gap: 8,
  },
  confirmTitle: { fontSize: 14, fontWeight: '600', color: '#111827' },
  confirmBody: { fontSize: 14, color: '#374151' },
});

function Btn({
  label,
  onPress,
  disabled,
  testID,
}: {
  label: string;
  onPress(): void;
  disabled?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      testID={testID}
      onPress={onPress}
      style={[styles.btn, disabled ? styles.btnDisabled : null]}
    >
      <Text style={styles.btnText}>{label}</Text>
    </Pressable>
  );
}

/**
 * Scene-number and page locking controls (Page setup panel). Native mirror of the web `LockingSection`;
 * the web `FormModal` confirm becomes an inline confirm panel. Status text comes from `productionState()`.
 */
export function LockingSection({
  host,
  labels,
}: {
  host: ScriptEditorHost;
  labels?: Partial<LockingSectionLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const model = host.model;
  const template = model.template();
  const prod = model.productionState();
  const sceneStyle = template.styles.some(
    s => s.id === template.sceneNumbering.styleId
  )
    ? resolveStyle(template, template.sceneNumbering.styleId)
    : null;
  const numbered = sceneStyle?.numbering?.enabled === true;

  const run = (id: string) => {
    const r = host.execute([{ id, params: {} }], { kind: 'local-command' });
    setError(r.ok ? null : l.errorRun(id));
  };

  return (
    <View style={styles.root} testID='locking-section'>
      <Text style={styles.heading}>{l.heading}</Text>

      <View style={styles.block}>
        <Text style={styles.status} testID='scene-lock-status'>
          {prod.scenesLocked
            ? l.scenesLockedAt(when(prod.scenesLockedAt))
            : l.scenesNotLocked}
        </Text>
        <View style={styles.row}>
          <Btn
            label={prod.scenesLocked ? l.relockScenes : l.lockScenes}
            disabled={!numbered}
            testID='lock-scenes'
            onPress={() => run('scene.lockNumbers')}
          />
          <Btn
            label={l.unlockScenes}
            disabled={!prod.scenesLocked}
            testID='unlock-scenes'
            onPress={() => run('scene.unlockNumbers')}
          />
        </View>
      </View>

      <View style={styles.block}>
        <Text style={styles.status} testID='page-lock-status'>
          {prod.pagesLocked
            ? l.pagesLockedAt(when(prod.pagesLockedAt), prod.pageLocks.length)
            : l.pagesNotLocked}
        </Text>
        <View style={styles.row}>
          <Btn
            label={prod.pagesLocked ? l.lockAPages : l.lockPages}
            testID='lock-pages'
            onPress={() => setConfirming(true)}
          />
          <Btn
            label={l.unlockPages}
            disabled={!prod.pagesLocked}
            testID='unlock-pages'
            onPress={() => run('page.unlock')}
          />
        </View>
        <Text style={styles.help}>{l.pagesHelp}</Text>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {confirming ? (
        <View style={styles.confirm} accessibilityRole='alert'>
          <Text style={styles.confirmTitle}>
            {prod.pagesLocked ? l.confirmTitleRelock : l.confirmTitleLock}
          </Text>
          <Text style={styles.confirmBody}>
            {prod.pagesLocked ? l.confirmBodyRelock : l.confirmBodyLock}
          </Text>
          <View style={styles.row}>
            <Btn label={l.cancel} onPress={() => setConfirming(false)} />
            <Btn
              label={l.lockPages}
              onPress={() => {
                setConfirming(false);
                run('page.lock');
              }}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}
