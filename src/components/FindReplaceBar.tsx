import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  getSelectionStore,
  type ScriptEditorHost,
} from '@sudobility/writing_ui_rn';
import {
  compareOrder,
  type SearchHit,
  type SearchProvider,
} from '../util/search/types';

export interface FindReplaceBarProps {
  host: ScriptEditorHost;
  providers: readonly SearchProvider[];
  onClose(): void;
  /** Extra positioning style (the app shell places the bar; defaults to a top-right floating card). */
  style?: StyleProp<ViewStyle>;
  labels?: Partial<FindReplaceLabels>;
}

export interface FindReplaceLabels {
  findPlaceholder: string;
  replacePlaceholder: string;
  matchCase: string;
  wholeWord: string;
  close: string;
  findPrev: string;
  findNext: string;
  replacePrev: string;
  replaceNext: string;
  replaceAll: string;
  noResults: string;
}

const DEFAULTS: FindReplaceLabels = {
  findPlaceholder: 'Find in project',
  replacePlaceholder: 'Replace with',
  matchCase: 'Match case',
  wholeWord: 'Whole word',
  close: 'Close',
  findPrev: '↑ Find',
  findNext: '↓ Find',
  replacePrev: '↑ Replace',
  replaceNext: '↓ Replace',
  replaceAll: 'Replace all',
  noResults: 'No results',
};

/**
 * Project-wide Find & Replace — the native mirror of `@sudobility/screenwriter_ui`'s `FindReplaceBar`. Searches
 * every surface its `providers` cover, merges hits into one reading order, and drives Find Next/Previous,
 * Replace and Find Next/Previous, and Replace All. Each provider reveals its own match (navigates to the
 * surface; the script moves the editor selection) and replaces its own text. The web global ⌘G/F3 shortcut is
 * omitted (RN is touch-first); Enter / Shift+Enter step through from the inputs.
 */
export function FindReplaceBar({
  host,
  providers,
  onClose,
  style,
  labels,
}: FindReplaceBarProps) {
  const t = { ...DEFAULTS, ...labels };
  // Recompute when the document changes (a replace, a remote edit): every surface derives from host.model.
  const [tick, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => host.subscribe(() => bump()), [host]);

  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [active, setActive] = useState<SearchHit | null>(null);
  const [revealNonce, setRevealNonce] = useState(0);
  const activeRef = useRef<SearchHit | null>(null);
  activeRef.current = active;

  const opts = { caseSensitive, wholeWord };
  const computeHits = (): SearchHit[] =>
    providers
      .flatMap(p => p.find(query, opts))
      .sort((a, b) => compareOrder(a.order, b.order));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const hits = useMemo(computeHits, [
    providers,
    query,
    caseSensitive,
    wholeWord,
    tick,
  ]);
  const activeIndex = active ? hits.findIndex(h => h.id === active.id) : -1;

  const providerOf = (hit: SearchHit): SearchProvider | undefined =>
    providers.find(p => p.id === hit.providerId);

  // Select + reveal the active hit, after app state / editor have committed.
  useEffect(() => {
    const h = activeRef.current;
    if (h) providerOf(h)?.reveal(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealNonce]);

  const reveal = (hit: SearchHit | null) => {
    setActive(hit);
    setRevealNonce(n => n + 1);
  };

  const caretOrder = (): readonly number[] | null => {
    for (const p of providers) {
      const c = p.cursor?.();
      if (c) return c;
    }
    return null;
  };

  const hasHits = hits.length > 0;
  const canFind = query.length > 0 && hasHits;
  const canReplace = canFind && replacement.length > 0;

  const findNext = () => {
    if (!hasHits) return;
    if (active && activeIndex >= 0)
      return reveal(hits[(activeIndex + 1) % hits.length]!);
    const ref = caretOrder();
    reveal(
      (ref && hits.find(h => compareOrder(h.order, ref) >= 0)) || hits[0]!
    );
  };

  const findPrev = () => {
    if (!hasHits) return;
    if (active && activeIndex >= 0)
      return reveal(hits[(activeIndex - 1 + hits.length) % hits.length]!);
    const ref = caretOrder();
    if (!ref) return reveal(hits[hits.length - 1]!);
    for (let i = hits.length - 1; i >= 0; i--)
      if (compareOrder(hits[i]!.order, ref) < 0) return reveal(hits[i]!);
    reveal(hits[hits.length - 1]!);
  };

  const replaceOne = (hit: SearchHit): boolean =>
    providerOf(hit)?.replace(hit, replacement) ?? false;

  const replaceAndFindNext = () => {
    if (!canReplace) return;
    if (!(active && activeIndex >= 0)) return findNext();
    const cur = active;
    if (!replaceOne(cur)) return;
    const next = computeHits();
    reveal(
      next.find(h => compareOrder(h.order, cur.order) > 0) ?? next[0] ?? null
    );
  };

  const replaceAndFindPrev = () => {
    if (!canReplace) return;
    if (!(active && activeIndex >= 0)) return findPrev();
    const cur = active;
    if (!replaceOne(cur)) return;
    const next = computeHits();
    for (let i = next.length - 1; i >= 0; i--)
      if (compareOrder(next[i]!.order, cur.order) < 0) return reveal(next[i]!);
    reveal(next[next.length - 1] ?? null);
  };

  const replaceAll = () => {
    if (!canReplace || !hasHits) return;
    const byProvider = new Map<string, SearchHit[]>();
    for (const h of hits)
      (
        byProvider.get(h.providerId) ??
        byProvider.set(h.providerId, []).get(h.providerId)!
      ).push(h);
    for (const [pid, group] of byProvider) {
      const p = providers.find(x => x.id === pid);
      if (!p) continue;
      if (p.replaceAll) p.replaceAll(group, replacement);
      else
        for (const h of [...group].sort((a, b) =>
          compareOrder(b.order, a.order)
        ))
          p.replace(h, replacement);
    }
    reveal(null);
  };

  // On open: seed the query from a one-element script selection.
  useEffect(() => {
    const sel = getSelectionStore(host).get();
    if (
      sel &&
      sel.anchor.elementId === sel.head.elementId &&
      sel.anchor.offset !== sel.head.offset
    ) {
      const v = host.model.element(sel.anchor.elementId as never);
      if (v) {
        const a = Math.min(sel.anchor.offset, sel.head.offset);
        const b = Math.max(sel.anchor.offset, sel.head.offset);
        const text = v.text.plain.slice(a, b);
        if (text && !text.includes('\n')) setQuery(text);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const counter = !query
    ? ''
    : hasHits
      ? `${activeIndex >= 0 ? activeIndex + 1 : 0}/${hits.length}`
      : t.noResults;

  return (
    <View
      accessibilityRole='search'
      accessibilityLabel='Find and replace'
      style={[styles.card, style]}
    >
      <View style={styles.row}>
        <TextInput
          style={styles.input}
          placeholder={t.findPlaceholder}
          accessibilityLabel={t.findPlaceholder}
          autoCorrect={false}
          autoCapitalize='none'
          autoFocus
          value={query}
          onChangeText={v => {
            setQuery(v);
            setActive(null);
          }}
          onSubmitEditing={() => findNext()}
          returnKeyType='search'
        />
        <Text style={styles.counter}>{counter}</Text>
        <Toggle
          on={caseSensitive}
          label={t.matchCase}
          text='Aa'
          onPress={() => {
            setCaseSensitive(v => !v);
            setActive(null);
          }}
        />
        <Toggle
          on={wholeWord}
          label={t.wholeWord}
          text='W'
          onPress={() => {
            setWholeWord(v => !v);
            setActive(null);
          }}
        />
        <Btn label={t.close} text='✕' onPress={onClose} />
      </View>

      <TextInput
        style={[styles.input, styles.replaceInput]}
        placeholder={t.replacePlaceholder}
        accessibilityLabel={t.replacePlaceholder}
        autoCorrect={false}
        autoCapitalize='none'
        value={replacement}
        onChangeText={setReplacement}
        onSubmitEditing={() => replaceAndFindNext()}
      />

      {active ? (
        <Text style={styles.surface} numberOfLines={1}>
          {active.surface}
        </Text>
      ) : null}

      <View style={styles.actions}>
        <Btn
          text={t.findPrev}
          disabled={!canFind}
          onPress={findPrev}
          label='Find previous'
        />
        <Btn
          text={t.findNext}
          disabled={!canFind}
          onPress={findNext}
          label='Find next'
        />
        <View style={{ flex: 1 }} />
        <Btn
          text={t.replacePrev}
          disabled={!canReplace}
          onPress={replaceAndFindPrev}
          label='Replace and find previous'
        />
        <Btn
          text={t.replaceNext}
          disabled={!canReplace}
          onPress={replaceAndFindNext}
          label='Replace and find next'
        />
        <Btn
          text={t.replaceAll}
          disabled={!canReplace}
          onPress={replaceAll}
          label='Replace all'
        />
      </View>
    </View>
  );
}

function Btn({
  text,
  onPress,
  disabled,
  label,
}: {
  text: string;
  onPress(): void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        disabled ? styles.btnDisabled : null,
        pressed && !disabled ? styles.btnPressed : null,
      ]}
    >
      <Text style={styles.btnText}>{text}</Text>
    </Pressable>
  );
}

function Toggle({
  on,
  text,
  onPress,
  label,
}: {
  on: boolean;
  text: string;
  onPress(): void;
  label: string;
}) {
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.btn, on ? styles.toggleOn : null]}
    >
      <Text style={[styles.btnText, on ? styles.toggleOnText : null]}>
        {text}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    top: 12,
    right: 16,
    width: 368,
    maxWidth: '94%',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#d4d4d4',
    backgroundColor: '#fff',
    padding: 8,
    gap: 8,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
    zIndex: 30,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  input: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 14,
    color: '#111827',
  },
  replaceInput: { flex: 0, width: '100%' },
  counter: { fontSize: 12, color: '#6b7280', width: 56, textAlign: 'center' },
  surface: { fontSize: 12, color: '#6b7280' },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexWrap: 'wrap',
  },
  btn: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  btnText: { fontSize: 12, color: '#262626' },
  btnPressed: { backgroundColor: '#f5f5f5' },
  btnDisabled: { opacity: 0.4 },
  toggleOn: { backgroundColor: '#262626', borderColor: '#262626' },
  toggleOnText: { color: '#fff' },
});
