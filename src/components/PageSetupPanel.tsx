import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Checkbox } from '@sudobility/components-rn';
import { resolveStyle } from '@sudobility/writing_core';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import { useModelTick } from '../hooks/useModelTick';
import { ChipSelect } from './ChipSelect';
import { LockingSection } from './LockingSection';

type Slot = 'left' | 'center' | 'right';
type Which = 'header' | 'footer';
const SLOTS: Slot[] = ['left', 'center', 'right'];
const PAGE_RE = /\{page\}\.?/g;

const TOKENS: [string, string][] = [
  ['{page}', 'page number'],
  ['{pages}', 'page count'],
  ['{title}', 'title'],
  ['{field:author}', 'author (any title page field)'],
  ['{draft}', 'draft date'],
  ['{date}', 'today'],
  ['{scene.heading}', 'current scene'],
];

const styles = StyleSheet.create({
  root: { gap: 18 },
  section: { gap: 8 },
  h4: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    color: '#737373',
  },
  rowLabel: { fontSize: 13, color: '#374151', marginBottom: 4 },
  slotRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  slotName: {
    width: 52,
    fontSize: 12,
    color: '#374151',
    textTransform: 'capitalize',
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 13,
    backgroundColor: '#ffffff',
    color: '#111827',
  },
  note: { fontSize: 12, color: '#737373' },
  tokenToggle: { fontSize: 12, color: '#2563eb' },
  token: { flexDirection: 'row', gap: 6, marginTop: 2 },
  code: {
    fontSize: 12,
    color: '#111827',
    backgroundColor: '#e5e7eb',
    borderRadius: 3,
    paddingHorizontal: 4,
    fontFamily: 'Courier',
  },
  tokenWhat: { fontSize: 12, color: '#525252' },
});

interface Spec {
  enabled: boolean;
  left: string;
  center: string;
  right: string;
  showOnFirstPage: boolean;
}

/** Header, footer, page-number position and scene numbering; edits go through template commands. Native mirror of
 * the web `PageSetupPanel`. */
export function PageSetupPanel({ host }: { host: ScriptEditorHost }) {
  useModelTick(host);
  const template = host.model.template() as unknown as {
    header: Spec;
    footer: Spec;
    pagination: {
      dialogue: { moreAtBottom: boolean; contAtTop: boolean };
      sceneContinueds: { bottom: boolean; top: boolean; numbered: boolean };
    };
    styles: { id: string }[];
    sceneNumbering: { styleId: string };
  };
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [tokensOpen, setTokensOpen] = useState(false);
  const focused = useRef<string | null>(null);

  const patch = (which: Which, p: Record<string, unknown>, group?: string) =>
    host.execute(
      [{ id: 'template.setHeaderFooter', params: { which, patch: p } }],
      { kind: 'local-typing', groupKey: group ?? `hf:${which}` }
    );

  useEffect(() => {
    setDraft(d => {
      const next = { ...d };
      for (const which of ['header', 'footer'] as const)
        for (const s of SLOTS)
          if (focused.current !== `${which}-${s}`)
            next[`${which}-${s}`] = template[which][s];
      return Object.keys(next).every(k => next[k] === d[k]) &&
        Object.keys(d).length === Object.keys(next).length
        ? d
        : next;
    });
  }, [template]);

  const spec = (which: Which): Spec => template[which];
  const pagePos = (): Slot | 'none' =>
    SLOTS.find(s => template.header[s].includes('{page}')) ?? 'none';
  const setPagePos = (pos: string) => {
    const h = spec('header');
    const next: Record<Slot, string> = {
      left: h.left,
      center: h.center,
      right: h.right,
    };
    for (const s of SLOTS) next[s] = next[s].replace(PAGE_RE, '').trim();
    if (pos !== 'none')
      next[pos as Slot] =
        `${next[pos as Slot] ? `${next[pos as Slot]} ` : ''}{page}.`;
    patch(
      'header',
      { ...next, enabled: SLOTS.some(s => next[s] !== '') },
      'hf:pagepos'
    );
  };
  const setSlot = (which: Which, slot: Slot, text: string) => {
    setDraft(d => ({ ...d, [`${which}-${slot}`]: text }));
    const s = spec(which);
    const enabled = SLOTS.some(o => (o === slot ? text : s[o]) !== '');
    patch(which, { [slot]: text, enabled }, `hf:${which}:${slot}`);
  };

  const pg = template.pagination;
  const setContinueds = (p: Record<string, boolean>) =>
    host.execute([{ id: 'template.setContinueds', params: p }]);

  const sceneStyle = template.styles.some(
    s => s.id === template.sceneNumbering.styleId
  )
    ? (resolveStyle(
        template as never,
        template.sceneNumbering.styleId as never
      ) as unknown as { numbering?: { enabled: boolean; position: string } })
    : null;
  const numbering = sceneStyle?.numbering;
  const sceneMode = !numbering?.enabled
    ? 'none'
    : numbering.position === 'inline'
      ? 'both'
      : numbering.position;

  return (
    <View style={styles.root} testID='page-setup-panel'>
      <View style={styles.section}>
        <Text style={styles.h4}>Page numbers</Text>
        <Text style={styles.rowLabel}>Position</Text>
        <ChipSelect
          options={[
            { value: 'right', label: 'Top right' },
            { value: 'center', label: 'Top center' },
            { value: 'left', label: 'Top left' },
            { value: 'none', label: 'None' },
          ]}
          value={pagePos()}
          onChange={setPagePos}
          accessibilityLabel='Page number position'
          testID='page-number-position'
        />
        <Checkbox
          checked={!spec('header').showOnFirstPage}
          onChange={c => patch('header', { showOnFirstPage: !c })}
          label='No header on the first page'
          testID='header-first-page'
        />
      </View>

      {(['header', 'footer'] as const).map(which => (
        <View key={which} style={styles.section}>
          <Text style={styles.h4}>
            {which === 'header' ? 'Header text' : 'Footer text'}
          </Text>
          {SLOTS.map(s => (
            <View key={s} style={styles.slotRow}>
              <Text style={styles.slotName}>{s}</Text>
              <TextInput
                testID={`${which}-${s}`}
                style={styles.input}
                autoCorrect={false}
                value={draft[`${which}-${s}`] ?? template[which][s]}
                onFocus={() => (focused.current = `${which}-${s}`)}
                onBlur={() => (focused.current = null)}
                onChangeText={t => setSlot(which, s, t)}
              />
            </View>
          ))}
          {which === 'footer' ? (
            <Checkbox
              checked={spec('footer').showOnFirstPage}
              onChange={c => patch('footer', { showOnFirstPage: c })}
              label='Show footer on the first page'
              testID='footer-first-page'
            />
          ) : null}
        </View>
      ))}

      <View>
        <Pressable onPress={() => setTokensOpen(o => !o)}>
          <Text style={styles.tokenToggle}>
            {tokensOpen ? '▾' : '▸'} Tokens you can use in header and footer
            text
          </Text>
        </Pressable>
        {tokensOpen ? (
          <View testID='token-help' style={{ marginTop: 4, gap: 2 }}>
            {TOKENS.map(([tok, what]) => (
              <View key={tok} style={styles.token}>
                <Text style={styles.code}>{tok}</Text>
                <Text style={styles.tokenWhat}>{what}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      <View style={styles.section}>
        <Text style={styles.h4}>Scene numbers</Text>
        <Text style={styles.rowLabel}>Show</Text>
        <ChipSelect
          options={[
            { value: 'none', label: 'Off' },
            { value: 'left', label: 'Left margin' },
            { value: 'right', label: 'Right margin' },
            { value: 'both', label: 'Both margins' },
          ]}
          value={sceneMode}
          onChange={mode =>
            host.execute([
              { id: 'template.setSceneNumbering', params: { mode } },
            ])
          }
          accessibilityLabel='Scene number mode'
          testID='scene-number-mode'
        />
        <Text style={styles.note}>
          Scenes are numbered automatically and renumber as you edit until you
          lock them; omitted scenes keep their number.
        </Text>
      </View>

      <LockingSection host={host} />

      <View style={styles.section}>
        <Text style={styles.h4}>Continueds</Text>
        <Checkbox
          checked={pg.dialogue.moreAtBottom && pg.dialogue.contAtTop}
          onChange={c => setContinueds({ moreAtBottom: c, contAtTop: c })}
          label="(MORE) and (CONT'D) when dialogue breaks across pages"
          testID='continueds-more'
        />
        <Checkbox
          checked={pg.sceneContinueds.bottom}
          onChange={c => setContinueds({ sceneBottom: c })}
          label='(CONTINUED) at the bottom of a page that ends mid-scene'
          testID='continueds-scene-bottom'
        />
        <Checkbox
          checked={pg.sceneContinueds.top}
          onChange={c => setContinueds({ sceneTop: c })}
          label='CONTINUED: at the top of the next page'
          testID='continueds-scene-top'
        />
        <View style={{ paddingLeft: 24 }}>
          <Checkbox
            checked={pg.sceneContinueds.numbered}
            disabled={!pg.sceneContinueds.top}
            onChange={c => setContinueds({ sceneNumbered: c })}
            label='Number them from the second page (CONTINUED: (2))'
            testID='continueds-scene-numbered'
          />
        </View>
      </View>
    </View>
  );
}
