import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type {
  GenerateScriptResult,
  ScriptElement,
} from '@sudobility/screenwriter_types';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import {
  headingText,
  insertScript,
  runGenerateScript,
} from '@sudobility/screenwriter_lib';
import { useAiActions } from '../hooks/useAiActions';
import { AiNotices } from './AiNotices';
import { AiRunButton } from './AiRunButton';

const STORY_MAX = 30_000;

/** Pre-localized copy for {@link GenerateScriptSection}; defaults match the web wording. */
export interface GenerateScriptLabels {
  heading: string;
  blurb: string;
  storyLabel: string;
  storyPlaceholder: string;
  titleLabel: string;
  generate: string;
  writing: string;
  insert: string;
  discard: string;
  inserted: (written: number, skipped: number) => string;
}

const DEFAULT_LABELS: GenerateScriptLabels = {
  heading: 'Generate script',
  blurb:
    'Tell the story in plain words; the AI writes it as a screenplay you can review before it goes into the script. Longer stories cost more credits.',
  storyLabel: 'Story',
  storyPlaceholder:
    'e.g. A lighthouse keeper finds a door in the rock one stormy night...',
  titleLabel: 'Title (optional)',
  generate: 'Generate script',
  writing: 'Writing the script...',
  insert: 'Insert into script',
  discard: 'Discard',
  inserted: (written, skipped) =>
    `Inserted ${written} element${written === 1 ? '' : 's'}.` +
    (skipped > 0
      ? ` ${skipped} skipped because this template has no style for them.`
      : '') +
    ' You can undo this from the editor.',
};

const ELEMENT_STYLE: Record<ScriptElement['type'], object> = {
  action: {},
  character: { fontWeight: '600', paddingLeft: 32, paddingTop: 4 },
  dialogue: { paddingLeft: 16 },
  parenthetical: { paddingLeft: 24, fontStyle: 'italic' },
  transition: { textAlign: 'right' },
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
  label: { fontSize: 12, color: '#737373' },
  input: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    backgroundColor: '#ffffff',
    fontSize: 13,
    color: '#111827',
  },
  story: { minHeight: 120, textAlignVertical: 'top' },
  note: { fontSize: 12, color: '#374151' },
  preview: { gap: 8 },
  title: { fontSize: 14, fontWeight: '600', color: '#111827' },
  scene: {
    gap: 2,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 6,
    padding: 8,
    backgroundColor: '#ffffff',
  },
  sceneHeading: { fontSize: 12, fontWeight: '600', color: '#111827' },
  element: { fontSize: 12, color: '#262626' },
  btns: { flexDirection: 'row', gap: 8 },
});

/**
 * "Generate script from a story": the writer tells the story in plain language, the AI returns scenes with
 * structured headings and typed elements, shown as a preview; "Insert into script" writes it through ordinary
 * editor commands. Native mirror of the web `GenerateScriptSection`.
 */
export function GenerateScriptSection({
  host,
  onInserted,
  labels,
}: {
  host: ScriptEditorHost;
  onInserted(firstElementId: string): void;
  labels?: Partial<GenerateScriptLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const ai = useAiActions();
  const [story, setStory] = useState('');
  const [title, setTitle] = useState('');
  const [script, setScript] = useState<GenerateScriptResult | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const generate = async () => {
    setNote(null);
    setScript(null);
    const out = await runGenerateScript(ai, story, title);
    if (out.status === 'ok') setScript(out.result);
  };

  const insert = () => {
    if (!script) return;
    const r = insertScript(host, script);
    setNote(l.inserted(r.written, r.skipped));
    setScript(null);
    setStory('');
    if (r.firstId) onInserted(r.firstId);
  };

  return (
    <View style={styles.root} testID='ai-generate-section'>
      <Text style={styles.heading}>{l.heading}</Text>
      <Text style={styles.blurb}>{l.blurb}</Text>
      <Text style={styles.label}>{l.storyLabel}</Text>
      <TextInput
        style={[styles.input, styles.story]}
        testID='ai-story'
        multiline
        value={story}
        onChangeText={t => setStory(t.slice(0, STORY_MAX))}
        placeholder={l.storyPlaceholder}
      />
      <Text style={styles.label}>{l.titleLabel}</Text>
      <TextInput
        style={styles.input}
        testID='ai-story-title'
        value={title}
        onChangeText={t => setTitle(t.slice(0, 120))}
        maxLength={120}
      />
      <AiRunButton
        label={l.generate}
        busyLabel={l.writing}
        busy={ai.busy}
        disabled={!story.trim() || !ai.available}
        onPress={() => void generate()}
        testID='ai-generate-script'
      />
      <AiNotices ai={ai} showCredits showTestBanner={false} />
      {note ? (
        <Text
          style={styles.note}
          testID='ai-generate-note'
          accessibilityRole='text'
        >
          {note}
        </Text>
      ) : null}
      {script ? (
        <View style={styles.preview} testID='ai-script-preview'>
          {script.title ? (
            <Text style={styles.title}>{script.title}</Text>
          ) : null}
          {script.scenes.map((s, i) => (
            <View key={i} style={styles.scene} testID='ai-script-scene'>
              <Text style={styles.sceneHeading}>{headingText(s.heading)}</Text>
              {s.elements.map((e, j) => (
                <Text key={j} style={[styles.element, ELEMENT_STYLE[e.type]]}>
                  {e.text}
                </Text>
              ))}
            </View>
          ))}
          <View style={styles.btns}>
            <AiRunButton
              label={l.insert}
              onPress={insert}
              testID='ai-script-insert'
            />
            <AiRunButton
              label={l.discard}
              variant='secondary'
              onPress={() => setScript(null)}
              testID='ai-script-discard'
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}
