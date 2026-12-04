import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Checkbox } from '@sudobility/components-rn';
import {
  formatRevisionDate,
  revisionReport,
  revisionShortName,
} from '@sudobility/writing_core';
import type { DocLayout } from '@sudobility/writing_core';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import { useModelTick } from '../hooks/useModelTick';
import { ChipSelect } from './ChipSelect';

/** Today's calendar date (local) as yyyy-mm-dd, for the date field. */
const todayInput = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** yyyy-mm-dd to UTC midnight of that calendar date. */
const inputToUtc = (s: string): number | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};

const styles = StyleSheet.create({
  root: { gap: 18 },
  section: { gap: 8 },
  h4: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    color: '#737373',
  },
  modeBtn: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#ffffff',
  },
  modeBtnOn: { borderColor: 'transparent' },
  modeBtnText: { fontSize: 13, color: '#111827' },
  modeBtnTextOn: { color: '#ffffff' },
  startRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  dateInput: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 13,
    backgroundColor: '#ffffff',
    width: 140,
    color: '#111827',
  },
  btn: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#ffffff',
  },
  btnText: { fontSize: 13, color: '#111827' },
  note: { fontSize: 12, color: '#737373' },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  setName: { fontSize: 13, fontWeight: '500', color: '#111827' },
  setDate: { fontSize: 12, color: '#737373' },
  setCount: { marginLeft: 'auto', fontSize: 12, color: '#525252' },
  smallBtn: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  smallBtnText: { fontSize: 12, color: '#111827' },
  pageLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  pageSetName: { fontSize: 13, fontWeight: '500' },
  pageLink: { fontSize: 13, color: '#1d4ed8', textDecorationLine: 'underline' },
  empty: { fontSize: 13, color: '#9ca3af' },
  error: { fontSize: 12, color: '#dc2626' },
});

/** Top-bar chip shown while Revision Mode is on: `REV: Blue`. Tap opens the panel. */
export function RevisionIndicator({
  host,
  onPress,
}: {
  host: ScriptEditorHost;
  onPress(): void;
}) {
  useModelTick(host);
  const rs = host.model.revisionState();
  if (!rs.mode) return null;
  const set = rs.sets.find(s => s.id === rs.activeSetId);
  if (!set) return null;
  return (
    <Pressable
      onPress={onPress}
      testID='rev-indicator'
      accessibilityLabel='Revision Mode is on. Open Revisions.'
      style={{
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 6,
        backgroundColor: set.textColor,
      }}
    >
      <Text style={{ fontSize: 13, fontWeight: '600', color: '#ffffff' }}>
        REV: {revisionShortName(set)}
      </Text>
    </Pressable>
  );
}

/** Revision sets, Revision Mode, mark display and the Revised Pages list. Native mirror of the web `RevisionsPanel`. */
export function RevisionsPanel({
  host,
  layout,
  onGoToPage,
}: {
  host: ScriptEditorHost;
  layout: DocLayout | null;
  /** Zero-based page index; the app switches to the Pages tab and scrolls there. */
  onGoToPage(index: number): void;
}) {
  useModelTick(host);
  const rs = host.model.revisionState();
  const report = revisionReport(host.model, layout ?? { pages: [] });
  const activeIndex = rs.sets.findIndex(s => s.id === rs.activeSetId);
  const firstIndex = rs.sets[0]?.mark === '' ? 1 : 0;
  const nextDefault =
    rs.sets[activeIndex >= 0 ? activeIndex + 1 : firstIndex] ??
    rs.sets[rs.sets.length - 1];
  const [picked, setPicked] = useState<string | null>(null);
  const [date, setDate] = useState(todayInput);
  const [error, setError] = useState<string | null>(null);
  const chosen = rs.sets.find(s => s.id === picked) ?? nextDefault;
  const active = rs.sets.find(s => s.id === rs.activeSetId);

  const run = (cmds: { id: string; params: Record<string, unknown> }[]) => {
    const r = host.execute(cmds, { kind: 'local-command' });
    setError(r.ok ? null : `Could not run ${cmds[0]?.id}.`);
    return r.ok;
  };
  const start = () => {
    if (!chosen) return;
    const when = inputToUtc(date);
    if (
      run([
        {
          id: 'revision.setCurrent',
          params: {
            setId: chosen.id,
            ...(when === null ? {} : { date: when }),
          },
        },
        { id: 'revision.mode', params: { on: true } },
      ])
    )
      setPicked(null);
  };
  const shown = rs.display !== 'none';
  const started = report.filter(
    r => r.markedElements > 0 || r.date !== null || r.setId === rs.activeSetId
  );
  const withPages = report.filter(r => r.pages.length > 0);

  return (
    <View style={styles.root} testID='revisions-panel'>
      <View style={styles.section}>
        <Text style={styles.h4}>Revision mode</Text>
        <Pressable
          testID='rev-mode-toggle'
          accessibilityState={{ selected: rs.mode, disabled: !active }}
          disabled={!active}
          onPress={() =>
            run([{ id: 'revision.mode', params: { on: !rs.mode } }])
          }
          style={[
            styles.modeBtn,
            rs.mode ? styles.modeBtnOn : null,
            rs.mode && active ? { backgroundColor: active.textColor } : null,
            !active ? { opacity: 0.4 } : null,
          ]}
        >
          <Text
            style={[styles.modeBtnText, rs.mode ? styles.modeBtnTextOn : null]}
          >
            {rs.mode ? `On: ${active ? revisionShortName(active) : ''}` : 'Off'}
          </Text>
        </Pressable>
        <Checkbox
          checked={shown}
          onChange={c =>
            run([
              {
                id: 'revision.setDisplay',
                params: { display: c ? 'all' : 'none', showPageColor: c },
              },
            ])
          }
          label='Show revision marks'
          testID='rev-display-toggle'
        />
      </View>

      <View style={styles.section}>
        <Text style={styles.h4}>Start new revision</Text>
        <View style={styles.startRow}>
          <ChipSelect
            options={rs.sets.map(s => ({
              value: s.id,
              label: revisionShortName(s),
            }))}
            value={chosen?.id ?? ''}
            onChange={setPicked}
            accessibilityLabel='Revision colour'
            testID='rev-set-select'
          />
          <TextInput
            testID='rev-date'
            accessibilityLabel='Revision date'
            style={styles.dateInput}
            value={date}
            onChangeText={setDate}
            placeholder='yyyy-mm-dd'
            placeholderTextColor='#9ca3af'
          />
        </View>
        <Pressable
          style={styles.btn}
          testID='rev-start'
          disabled={!chosen}
          onPress={start}
        >
          <Text style={styles.btnText}>
            Start revision{chosen ? `: ${revisionShortName(chosen)}` : ''}
          </Text>
        </Pressable>
        <Text style={styles.note}>
          Starting a revision turns Revision Mode on. Edits are marked with an
          asterisk in the margin; pages carry the colour and date.
        </Text>
      </View>

      <View style={styles.section} testID='rev-sets'>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={styles.h4}>Revision sets</Text>
          <Pressable
            style={[styles.smallBtn, { marginLeft: 'auto' }]}
            testID='rev-clear-all'
            disabled={!report.some(r => r.markedElements > 0)}
            onPress={() => run([{ id: 'revision.clear', params: {} }])}
          >
            <Text style={styles.smallBtnText}>Clear all marks</Text>
          </Pressable>
        </View>
        {started.length === 0 ? (
          <Text style={styles.empty}>No revisions yet.</Text>
        ) : null}
        {started.map(r => (
          <View key={r.setId} style={styles.setRow} testID='rev-set'>
            <View style={[styles.dot, { backgroundColor: r.color }]} />
            <Text style={styles.setName}>{revisionShortName(r)}</Text>
            <Text style={styles.setDate}>
              {r.date === null ? '' : formatRevisionDate(r.date)}
            </Text>
            <Text style={styles.setCount} testID='rev-set-count'>
              {r.markedElements} marked
            </Text>
            <Pressable
              style={styles.smallBtn}
              testID='rev-clear-set'
              disabled={r.markedElements === 0}
              onPress={() =>
                run([{ id: 'revision.clear', params: { setId: r.setId } }])
              }
            >
              <Text style={styles.smallBtnText}>Clear marks</Text>
            </Pressable>
          </View>
        ))}
      </View>

      <View style={styles.section} testID='rev-pages'>
        <Text style={styles.h4}>Revised pages</Text>
        {withPages.length === 0 ? (
          <Text style={styles.empty}>No revised pages.</Text>
        ) : null}
        {withPages.map(r => (
          <View key={r.setId} style={styles.pageLine} testID='rev-pages-set'>
            <Text style={[styles.pageSetName, { color: r.color }]}>
              {revisionShortName(r)}:{' '}
            </Text>
            {r.pages.map((p, i) => (
              <Text key={p.index}>
                {i > 0 ? <Text style={styles.setDate}>, </Text> : null}
                <Text
                  style={styles.pageLink}
                  testID='rev-page-link'
                  onPress={() => onGoToPage(p.index)}
                >
                  {p.label}
                </Text>
              </Text>
            ))}
          </View>
        ))}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}
