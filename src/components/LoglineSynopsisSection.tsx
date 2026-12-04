import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import type { LoglineSynopsisResult } from '@sudobility/screenwriter_types';
import { runLoglineSynopsis } from '@sudobility/screenwriter_lib';
import { useAiActions } from '../hooks/useAiActions';
import { AiNotices } from './AiNotices';
import { AiRunButton } from './AiRunButton';

/** Pre-localized copy for {@link LoglineSynopsisSection}; defaults match the web wording. */
export interface LoglineSynopsisLabels {
  heading: string;
  blurb: string;
  generate: string;
  regenerate: string;
  writing: string;
  empty: string;
  logline: string;
  synopsis: string;
  treatment: string;
  genre: string;
  copy: string;
}

const DEFAULT_LABELS: LoglineSynopsisLabels = {
  heading: 'Logline & synopsis',
  blurb:
    'Pitch material — logline, genre, synopsis and a short treatment — written from the whole script.',
  generate: 'Generate logline & synopsis',
  regenerate: 'Regenerate',
  writing: 'Writing…',
  empty: 'Write some script first.',
  logline: 'Logline',
  synopsis: 'Synopsis',
  treatment: 'Treatment',
  genre: 'Genre: ',
  copy: 'Copy',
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
  status: { fontSize: 12, color: '#374151' },
  result: {
    gap: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#ffffff',
    borderRadius: 6,
    padding: 8,
  },
  fieldHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fieldLabel: {
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
    color: '#737373',
  },
  copy: { fontSize: 10, color: '#737373', textDecorationLine: 'underline' },
  fieldText: { fontSize: 13, color: '#111827' },
  genre: { fontSize: 13, color: '#111827' },
  genreLabel: { fontWeight: '500' },
});

function Field({
  label,
  text,
  onCopy,
  copyLabel,
}: {
  label: string;
  text: string;
  onCopy?: (t: string) => void;
  copyLabel: string;
}) {
  return (
    <View testID={`ai-logline-${label.toLowerCase()}`}>
      <View style={styles.fieldHead}>
        <Text style={styles.fieldLabel}>{label}</Text>
        {onCopy ? (
          <Pressable accessibilityRole='button' onPress={() => onCopy(text)}>
            <Text style={styles.copy}>{copyLabel}</Text>
          </Pressable>
        ) : null}
      </View>
      <Text style={styles.fieldText} selectable>
        {text}
      </Text>
    </View>
  );
}

/**
 * Pitch material from the whole script: logline, genre, synopsis and a short treatment. A synchronous AI action
 * (gated by consent/credits via useAiActions). The result is shown for the writer to copy; nothing is written into
 * the document. Native mirror of the web section; clipboard is a platform API, so `onCopy` is injected (the Copy
 * control shows only when provided — otherwise the text is `selectable`).
 */
export function LoglineSynopsisSection({
  host,
  onCopy,
  labels,
}: {
  host: ScriptEditorHost;
  onCopy?: (text: string) => void;
  labels?: Partial<LoglineSynopsisLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const ai = useAiActions();
  const [result, setResult] = useState<LoglineSynopsisResult | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const generate = async () => {
    setMessage(null);
    const out = await runLoglineSynopsis(ai, host);
    if (out.status === 'empty') {
      setMessage(l.empty);
      return;
    }
    if (out.status === 'ok') setResult(out.result);
  };

  return (
    <View style={styles.root} testID='ai-logline-section'>
      <Text style={styles.heading}>{l.heading}</Text>
      <Text style={styles.blurb}>{l.blurb}</Text>
      <AiRunButton
        label={result ? l.regenerate : l.generate}
        busyLabel={l.writing}
        busy={ai.busy}
        disabled={!ai.available}
        onPress={() => void generate()}
        testID='ai-logline-button'
      />
      <AiNotices ai={ai} showTestBanner={false} />
      {message ? (
        <Text style={styles.status} accessibilityRole='text'>
          {message}
        </Text>
      ) : null}
      {result ? (
        <View style={styles.result} testID='ai-logline-result'>
          <Field
            label={l.logline}
            text={result.logline}
            onCopy={onCopy}
            copyLabel={l.copy}
          />
          {result.genre.length > 0 ? (
            <Text style={styles.genre}>
              <Text style={styles.genreLabel}>{l.genre}</Text>
              {result.genre.join(', ')}
            </Text>
          ) : null}
          <Field
            label={l.synopsis}
            text={result.synopsis}
            onCopy={onCopy}
            copyLabel={l.copy}
          />
          <Field
            label={l.treatment}
            text={result.treatment}
            onCopy={onCopy}
            copyLabel={l.copy}
          />
        </View>
      ) : null}
    </View>
  );
}
