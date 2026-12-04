import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import type {
  BreakdownCategory,
  ScriptBreakdownResult,
} from '@sudobility/screenwriter_types';
import { runScriptBreakdown } from '@sudobility/screenwriter_lib';
import { useAiActions } from '../hooks/useAiActions';
import { AiNotices } from './AiNotices';
import { AiRunButton } from './AiRunButton';

const LABEL: Record<BreakdownCategory, string> = {
  cast: 'Cast',
  extras: 'Extras',
  stunts: 'Stunts',
  props: 'Props',
  wardrobe: 'Wardrobe',
  makeupHair: 'Makeup/Hair',
  setDressing: 'Set dressing',
  vehicles: 'Vehicles',
  animals: 'Animals',
  sfx: 'SFX',
  vfx: 'VFX',
  sound: 'Sound',
  special: 'Special',
};

/** Pre-localized copy for {@link ScriptBreakdownSection}; defaults match the web wording. */
export interface ScriptBreakdownLabels {
  heading: string;
  blurb: string;
  run: string;
  rerun: string;
  busy: string;
  copy: string;
  empty: string;
  none: string;
}

const DEFAULT_LABELS: ScriptBreakdownLabels = {
  heading: 'Script breakdown',
  blurb:
    'A production breakdown — cast, props, wardrobe, VFX, stunts and more — scene by scene.',
  run: 'Break down the script',
  rerun: 'Re-run breakdown',
  busy: 'Breaking down…',
  copy: 'Copy breakdown',
  empty: 'Add some scenes first.',
  none: 'No production elements were found.',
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
  msg: { fontSize: 12, color: '#374151' },
  result: {
    gap: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#ffffff',
    borderRadius: 6,
    padding: 8,
  },
  scene: {
    gap: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#f5f5f5',
    paddingTop: 4,
  },
  sceneHeading: { fontSize: 13, fontWeight: '500', color: '#111827' },
  row: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  cat: {
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
    color: '#737373',
    width: 80,
  },
  items: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  item: {
    backgroundColor: '#f5f5f5',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    fontSize: 12,
    color: '#262626',
  },
});

/**
 * An AD-style production breakdown: each scene's cast, props, wardrobe, VFX, stunts, etc., grouped by category.
 * Read-only. `onCopy` is injected (clipboard is a platform API on native). Native mirror of the web section.
 */
export function ScriptBreakdownSection({
  host,
  onJumpTo,
  onCopy,
  labels,
}: {
  host: ScriptEditorHost;
  onJumpTo(sceneId: string): void;
  onCopy?: (text: string) => void;
  labels?: Partial<ScriptBreakdownLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const ai = useAiActions();
  const [result, setResult] = useState<ScriptBreakdownResult | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const scenes = host.model.scenes();
  const headingOf = useMemo(
    () =>
      new Map(
        scenes.map(s => [String(s.id), s.headingText || 'Untitled scene'])
      ),
    [scenes]
  );

  const ordered = useMemo(() => {
    if (!result) return [];
    const byId = new Map(result.scenes.map(s => [s.sceneId, s]));
    return scenes
      .map(s => byId.get(String(s.id)))
      .filter(
        (s): s is ScriptBreakdownResult['scenes'][number] =>
          !!s && s.elements.length > 0
      );
  }, [result, scenes]);

  const run = async () => {
    setMessage(null);
    const out = await runScriptBreakdown(ai, host);
    if (out.status === 'empty') {
      setMessage(l.empty);
      return;
    }
    if (out.status === 'ok') {
      setResult(out.result);
      if (out.result.scenes.length === 0) setMessage(l.none);
    }
  };

  const exportText = () =>
    ordered
      .map(
        s =>
          `${headingOf.get(s.sceneId) ?? s.sceneId}\n` +
          s.elements
            .map(e => `  ${LABEL[e.category]}: ${e.items.join(', ')}`)
            .join('\n')
      )
      .join('\n\n');

  return (
    <View style={styles.root} testID='ai-breakdown-section'>
      <Text style={styles.heading}>{l.heading}</Text>
      <Text style={styles.blurb}>{l.blurb}</Text>
      <AiRunButton
        label={result ? l.rerun : l.run}
        busyLabel={l.busy}
        busy={ai.busy}
        disabled={!ai.available}
        onPress={() => void run()}
        testID='ai-breakdown-button'
      />
      <AiNotices ai={ai} showTestBanner={false} />
      {message ? (
        <Text style={styles.msg} accessibilityRole='text'>
          {message}
        </Text>
      ) : null}
      {ordered.length > 0 ? (
        <View style={styles.result} testID='ai-breakdown-result'>
          {onCopy ? (
            <AiRunButton
              label={l.copy}
              variant='secondary'
              onPress={() => onCopy(exportText())}
              testID='ai-breakdown-copy'
            />
          ) : null}
          {ordered.map(s => (
            <View
              key={s.sceneId}
              style={styles.scene}
              testID='ai-breakdown-scene'
            >
              <Pressable
                accessibilityRole='button'
                onPress={() => onJumpTo(s.sceneId)}
              >
                <Text style={styles.sceneHeading}>
                  {headingOf.get(s.sceneId)}
                </Text>
              </Pressable>
              {s.elements.map(e => (
                <View
                  key={e.category}
                  style={styles.row}
                  testID='ai-breakdown-category'
                >
                  <Text style={styles.cat}>{LABEL[e.category]}</Text>
                  <View style={styles.items}>
                    {e.items.map((it, i) => (
                      <Text key={i} style={styles.item}>
                        {it}
                      </Text>
                    ))}
                  </View>
                </View>
              ))}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
