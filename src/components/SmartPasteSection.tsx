import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  AI_ACTION_LIMITS,
  countWords,
  type GenerateScriptResult,
  type PastedCharacter,
  type ScriptElement,
  type SmartPastePlotsResult,
  type SmartPasteScriptResult,
} from '@sudobility/screenwriter_types';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import {
  applyCharacters,
  applyPlots,
  type CharacterPlan,
  type ClipboardText,
  headingText,
  insertRows,
  pastedRows,
  planCharacters,
  planPlots,
  runGenerateScript,
  runSmartPasteCharacters,
  runSmartPastePlots,
  runSmartPasteScript,
  type ScriptRow,
  scriptRows,
  SKELETON_SECTIONS,
} from '@sudobility/screenwriter_lib';
import { useModelTick } from '../hooks/useModelTick';
import { useAiActions } from '../hooks/useAiActions';
import { AiNotices } from './AiNotices';
import { AiRunButton } from './AiRunButton';
import { ChipSelect } from './ChipSelect';

export type SmartPasteKind = 'characters' | 'script' | 'story' | 'plots';

const KINDS: Record<
  SmartPasteKind,
  {
    label: string;
    about: string;
    run: string;
    busy: string;
    wordsMax: number;
    charsMax: number;
  }
> = {
  characters: {
    label: 'Characters',
    about:
      'Finds the characters in the text and builds their skeletons. A character you already have keeps what you wrote: only blank fields are filled.',
    run: 'Build characters',
    busy: 'Reading the characters...',
    wordsMax: AI_ACTION_LIMITS.pasteWordsMax,
    charsMax: AI_ACTION_LIMITS.pasteCharsMax,
  },
  script: {
    label: 'Script',
    about:
      'Formats the text as a script: scene headings, action, characters, dialogue. Your words are kept as they are.',
    run: 'Format as script',
    busy: 'Formatting the script...',
    wordsMax: AI_ACTION_LIMITS.pasteScriptWordsMax,
    charsMax: AI_ACTION_LIMITS.pasteScriptCharsMax,
  },
  story: {
    label: 'Story',
    about:
      'Takes the text as a story and writes a script from it: the AI writes the scenes, action and dialogue.',
    run: 'Write script from story',
    busy: 'Writing the script...',
    wordsMax: Infinity,
    charsMax: AI_ACTION_LIMITS.storyMax,
  },
  plots: {
    label: 'Plots',
    about:
      'Finds the main plot and the subplots in the text. A plot you already wrote is kept: only empty ones are filled, new subplots are added.',
    run: 'Build plots',
    busy: 'Reading the plots...',
    wordsMax: AI_ACTION_LIMITS.pasteWordsMax,
    charsMax: AI_ACTION_LIMITS.pasteCharsMax,
  },
};

const FIELD_LABEL: Record<string, string> = Object.fromEntries(
  Object.values(SKELETON_SECTIONS).flatMap(s =>
    s.fields.map(f => [f.key, f.label] as const)
  )
);
const fieldLabels = (keys: string[]): string =>
  keys.map(k => FIELD_LABEL[k] ?? k).join(', ');
const plural = (n: number, one: string, many = `${one}s`): string =>
  `${n} ${n === 1 ? one : many}`;

type Result =
  | { kind: 'characters'; characters: PastedCharacter[] }
  | { kind: 'plots'; plots: SmartPastePlotsResult }
  | {
      kind: 'script';
      rows: ScriptRow[];
      scenes: SmartPasteScriptResult['scenes'];
    }
  | {
      kind: 'story';
      rows: ScriptRow[];
      scenes: SmartPasteScriptResult['scenes'];
      title: string | null;
    };

const ELEMENT_STYLE: Record<ScriptElement['type'], object> = {
  action: {},
  character: { fontWeight: '600', paddingLeft: 32, paddingTop: 4 },
  parenthetical: { paddingLeft: 24, fontStyle: 'italic' },
  dialogue: { paddingLeft: 16 },
  transition: { textAlign: 'right' },
};

const asPastedScenes = (
  script: GenerateScriptResult
): SmartPasteScriptResult['scenes'] =>
  script.scenes.map(s => ({
    heading: headingText(s.heading),
    elements: s.elements,
  }));

const styles = StyleSheet.create({
  root: { gap: 8 },
  heading: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    color: '#737373',
  },
  blurb: { fontSize: 12, color: '#525252' },
  about: { fontSize: 12, color: '#525252' },
  clipError: {
    fontSize: 12,
    color: '#78350f',
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fcd34d',
    borderRadius: 6,
    padding: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    backgroundColor: '#ffffff',
    fontSize: 13,
    color: '#111827',
    minHeight: 72,
    textAlignVertical: 'top',
  },
  meta: { fontSize: 11, color: '#737373' },
  tooLong: {
    fontSize: 12,
    color: '#991b1b',
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: 6,
    padding: 8,
  },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  note: { fontSize: 12, color: '#374151' },
  result: { gap: 8 },
  card: {
    gap: 2,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#ffffff',
    borderRadius: 6,
    padding: 8,
  },
  tickRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#9ca3af',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkboxOn: { backgroundColor: '#171717', borderColor: '#171717' },
  checkboxOff: { opacity: 0.4 },
  checkMark: { color: '#ffffff', fontSize: 12, lineHeight: 14 },
  name: { fontSize: 13, fontWeight: '500', color: '#111827' },
  tag: { fontSize: 10, textTransform: 'uppercase', color: '#737373' },
  detail: { fontSize: 12, color: '#374151' },
  kept: { fontSize: 12, color: '#9ca3af', textDecorationLine: 'line-through' },
  sceneHeading: { fontSize: 12, fontWeight: '600', color: '#111827' },
  element: { fontSize: 12, color: '#262626' },
  muted: { fontSize: 12, color: '#525252' },
});

function Checkbox({
  checked,
  disabled,
  onToggle,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onToggle(): void;
  label: string;
}) {
  return (
    <Pressable
      accessibilityRole='checkbox'
      accessibilityState={{ checked, disabled: !!disabled }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onToggle}
      style={[
        styles.checkbox,
        checked ? styles.checkboxOn : null,
        disabled ? styles.checkboxOff : null,
      ]}
    >
      {checked ? <Text style={styles.checkMark}>✓</Text> : null}
    </Pressable>
  );
}

/**
 * Smart Paste: pick what the text holds (characters, a script, a story, plots); the AI turns it into structured
 * data, shown first; nothing is written until "Apply". Native mirror of the web `SmartPasteSection`. Clipboard
 * reading is a platform API, so `readClipboard` is injected (optional); a manual paste box is always offered.
 */
export function SmartPasteSection({
  host,
  scene,
  onInserted,
  readClipboard,
  labels,
}: {
  host: ScriptEditorHost;
  scene: { id: string; heading: string } | null;
  onInserted(firstElementId: string): void;
  /** Reads the device clipboard (app injects e.g. @react-native-clipboard/clipboard). */
  readClipboard?: () => Promise<ClipboardText>;
  labels?: {
    heading?: string;
    blurb?: string;
    pasteLabel?: string;
    readClipboard?: string;
  };
}) {
  const L = {
    heading: 'Smart Paste',
    blurb:
      'Choose what your text is. The AI reads it and you review the result before anything is written.',
    pasteLabel: 'Paste or type the text here',
    readClipboard: 'Read clipboard',
    ...labels,
  };
  useModelTick(host);
  const ai = useAiActions();
  const [kind, setKind] = useState<SmartPasteKind | ''>('');
  const [manual, setManual] = useState('');
  const [clip, setClip] = useState<ClipboardText | null>(null);
  const [clipError, setClipError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const [note, setNote] = useState<string | null>(null);

  const read = async () => {
    if (!readClipboard) return;
    setClipError(null);
    try {
      const c = await readClipboard();
      if (c.text) {
        setClip(c);
        setManual(c.text);
      } else setClipError('The clipboard has no text. Paste or type it below.');
    } catch {
      setClipError(
        'Could not read the clipboard. Paste or type the text below.'
      );
    }
  };

  const spec = kind ? KINDS[kind] : null;
  const text = clip?.text ?? manual;
  const words = countWords(text);
  const tooLong =
    !!spec && (words > spec.wordsMax || text.length > spec.charsMax);

  const run = async () => {
    if (!kind || !text || tooLong) return;
    setResult(null);
    setNote(null);
    setUnticked(new Set());
    if (kind === 'characters') {
      const out = await runSmartPasteCharacters(
        ai,
        host,
        text,
        AI_ACTION_LIMITS.pasteKnownNamesMax
      );
      if (out.status === 'ok')
        setResult({ kind, characters: out.result.characters });
    } else if (kind === 'plots') {
      const out = await runSmartPastePlots(ai, text);
      if (out.status === 'ok') setResult({ kind, plots: out.result });
    } else if (kind === 'script') {
      const out = await runSmartPasteScript(ai, text);
      if (out.status === 'ok')
        setResult({
          kind,
          scenes: out.result.scenes,
          rows: pastedRows(out.result.scenes),
        });
    } else {
      const out = await runGenerateScript(ai, text);
      if (out.status === 'ok')
        setResult({
          kind,
          title: out.result.title,
          scenes: asPastedScenes(out.result),
          rows: scriptRows(out.result),
        });
    }
  };

  const done = (message: string) => {
    setNote(message);
    setResult(null);
    setClip(null);
    setManual('');
    setKind('');
  };

  const toggle = (key: string) =>
    setUnticked(u => {
      const n = new Set(u);
      if (!n.delete(key)) n.add(key);
      return n;
    });

  const plans: CharacterPlan[] =
    result?.kind === 'characters'
      ? planCharacters(host, result.characters)
      : [];
  const chosen = plans.filter(p => p.changes && !unticked.has(p.name));
  const plotChanges =
    result?.kind === 'plots' ? planPlots(host, result.plots) : [];

  const apply = () => {
    if (!result) return;
    if (result.kind === 'characters') {
      const r = applyCharacters(
        host,
        result.characters.filter(c => !unticked.has(c.name))
      );
      const parts = [
        r.created.length
          ? `${plural(r.created.length, 'character')} added (${r.created.join(', ')})`
          : '',
        r.updated.length
          ? `${r.updated.length} updated (${r.updated.join(', ')})`
          : '',
        r.failed.length
          ? `${r.failed.length} could not be written (${r.failed.join(', ')})`
          : '',
      ].filter(Boolean);
      done(
        `${parts.length ? parts.join('; ') : 'Nothing to change'}. See Catalog, Characters. You can undo this from the editor.`
      );
    } else if (result.kind === 'plots') {
      const changes = applyPlots(host, result.plots);
      const written = changes.filter(c => c.kind !== 'kept');
      const kept = changes.length - written.length;
      done(
        (written.length
          ? `${plural(written.length, 'plot')} written (${written.map(c => c.name).join(', ')})`
          : 'Nothing to change') +
          (kept
            ? `; ${kept} kept as you wrote ${kept === 1 ? 'it' : 'them'}`
            : '') +
          '. See Catalog, Story. You can undo this from the editor.'
      );
    } else {
      const r = insertRows(host, result.rows, scene?.id);
      done(
        `Inserted ${plural(r.written, 'element')}${scene ? ` after "${scene.heading || 'the current scene'}"` : ''}.` +
          (r.skipped > 0
            ? ` ${r.skipped} skipped because this template has no style for them.`
            : '') +
          ' You can undo this from the editor.'
      );
      if (r.firstId) onInserted(r.firstId);
    }
  };

  return (
    <View style={styles.root} testID='smart-paste-section'>
      <Text style={styles.heading}>{L.heading}</Text>
      <Text style={styles.blurb}>{L.blurb}</Text>
      <ChipSelect
        options={(Object.keys(KINDS) as SmartPasteKind[]).map(k => ({
          value: k,
          label: KINDS[k].label,
        }))}
        value={kind}
        onChange={v => setKind(v as SmartPasteKind)}
        disabled={ai.busy || !ai.available}
        accessibilityLabel='Smart Paste'
        testID='smart-paste-select'
      />

      {spec ? (
        <View style={styles.result} testID='smart-paste-source'>
          <Text style={styles.about}>{spec.about}</Text>
          {clipError ? (
            <Text
              style={styles.clipError}
              testID='smart-paste-clip-error'
              accessibilityRole='alert'
            >
              {clipError}
            </Text>
          ) : null}
          <Text style={styles.meta}>{L.pasteLabel}</Text>
          <TextInput
            style={styles.input}
            testID='smart-paste-box'
            multiline
            value={manual}
            onChangeText={t => {
              setManual(t);
              setClip(null);
            }}
          />
          {text ? (
            <Text
              style={styles.meta}
              testID='smart-paste-words'
            >{`${plural(words, 'word')}${clip?.styled ? ', styled text' : ''}`}</Text>
          ) : null}
          {tooLong ? (
            <Text
              style={styles.tooLong}
              testID='smart-paste-too-long'
              accessibilityRole='alert'
            >
              {`That is too long for ${spec.label}: at most ${Number.isFinite(spec.wordsMax) ? `${spec.wordsMax.toLocaleString('en')} words` : `${spec.charsMax.toLocaleString('en')} characters`} at once. Nothing was sent or charged.`}
            </Text>
          ) : null}
          <View style={styles.btns}>
            <AiRunButton
              label={spec.run}
              busyLabel={spec.busy}
              busy={ai.busy}
              disabled={!text || tooLong || !ai.available}
              onPress={() => void run()}
              testID='smart-paste-run'
            />
            {readClipboard ? (
              <AiRunButton
                label={L.readClipboard}
                variant='secondary'
                disabled={ai.busy}
                onPress={() => void read()}
                testID='smart-paste-reread'
              />
            ) : null}
          </View>
        </View>
      ) : null}

      <AiNotices ai={ai} showCredits showTestBanner={false} />
      {note ? (
        <Text
          style={styles.note}
          testID='smart-paste-note'
          accessibilityRole='text'
        >
          {note}
        </Text>
      ) : null}

      {result?.kind === 'characters' ? (
        <View style={styles.result} testID='smart-paste-result'>
          {plans.length === 0 ? (
            <Text style={styles.muted}>
              The AI found no characters in that text.
            </Text>
          ) : null}
          {plans.map(p => (
            <View
              key={p.name}
              style={styles.card}
              testID='smart-paste-character'
            >
              <View style={styles.tickRow}>
                <Checkbox
                  checked={p.changes && !unticked.has(p.name)}
                  disabled={!p.changes}
                  onToggle={() => toggle(p.name)}
                  label={`Apply ${p.name}`}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>
                    {p.existingName ?? p.name}{' '}
                    <Text style={styles.tag}>
                      {!p.entityId
                        ? 'new'
                        : p.changes
                          ? 'existing'
                          : 'nothing new'}
                    </Text>
                  </Text>
                  {p.stages.map((s, i) => (
                    <Text
                      key={i}
                      style={styles.detail}
                      testID='smart-paste-stage'
                    >
                      {s.kind === 'new' &&
                        `${p.entityId ? 'Adds age' : 'Age'} ${s.age}: ${fieldLabels(s.filled.filter(k => k !== 'age')) || 'age only'}`}
                      {s.kind === 'fill' &&
                        `Age ${s.age}: fills ${fieldLabels(s.filled)}`}
                      {s.kind === 'same' &&
                        `Age ${s.age}: nothing to fill, your own text is kept`}
                    </Text>
                  ))}
                  {p.newAliases.length > 0 ? (
                    <Text
                      style={styles.detail}
                    >{`Also known as: ${p.newAliases.join(', ')}`}</Text>
                  ) : null}
                </View>
              </View>
            </View>
          ))}
          <View style={styles.btns}>
            <AiRunButton
              label={`Apply (${chosen.length})`}
              disabled={chosen.length === 0}
              onPress={apply}
              testID='smart-paste-apply'
            />
            <AiRunButton
              label='Discard'
              variant='secondary'
              onPress={() => setResult(null)}
              testID='smart-paste-discard'
            />
          </View>
        </View>
      ) : null}

      {result?.kind === 'plots' ? (
        <View style={styles.result} testID='smart-paste-result'>
          {plotChanges.length === 0 ? (
            <Text style={styles.muted}>
              The AI found no plots in that text.
            </Text>
          ) : null}
          {plotChanges.map((c, i) => (
            <View key={i} style={styles.card} testID='smart-paste-plot'>
              <Text style={styles.name}>
                {c.name}{' '}
                <Text style={styles.tag}>
                  {c.kind === 'new'
                    ? 'new subplot'
                    : c.kind === 'fill'
                      ? 'fills empty'
                      : 'kept as you wrote it'}
                </Text>
              </Text>
              <Text style={c.kind === 'kept' ? styles.kept : styles.detail}>
                {c.text}
              </Text>
            </View>
          ))}
          <View style={styles.btns}>
            <AiRunButton
              label='Apply'
              disabled={!plotChanges.some(c => c.kind !== 'kept')}
              onPress={apply}
              testID='smart-paste-apply'
            />
            <AiRunButton
              label='Discard'
              variant='secondary'
              onPress={() => setResult(null)}
              testID='smart-paste-discard'
            />
          </View>
        </View>
      ) : null}

      {result?.kind === 'script' || result?.kind === 'story' ? (
        <View style={styles.result} testID='smart-paste-result'>
          {result.kind === 'story' && result.title ? (
            <Text style={styles.name}>{result.title}</Text>
          ) : null}
          {result.scenes.map((s, i) => (
            <View key={i} style={styles.card} testID='smart-paste-scene'>
              <Text style={styles.sceneHeading}>
                {s.heading ?? '(before the first scene heading)'}
              </Text>
              {s.elements.map((e, j) => (
                <Text key={j} style={[styles.element, ELEMENT_STYLE[e.type]]}>
                  {e.text}
                </Text>
              ))}
            </View>
          ))}
          <Text style={styles.muted} testID='smart-paste-target'>
            {scene
              ? `Goes after the scene ${scene.heading || '(untitled scene)'}.`
              : 'Goes at the end of the script (tap in the script to choose a scene).'}
          </Text>
          <View style={styles.btns}>
            <AiRunButton
              label='Insert into script'
              onPress={apply}
              testID='smart-paste-apply'
            />
            <AiRunButton
              label='Discard'
              variant='secondary'
              onPress={() => setResult(null)}
              testID='smart-paste-discard'
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}
