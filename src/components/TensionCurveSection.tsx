import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import type { TensionCurveResult } from '@sudobility/screenwriter_types';
import { runTensionCurve } from '@sudobility/screenwriter_lib';
import { useAiActions } from '../hooks/useAiActions';
import { AiNotices } from './AiNotices';
import { AiRunButton } from './AiRunButton';

const W = 320;
const H = 120;
const PAD = { top: 10, right: 8, bottom: 8, left: 8 };

/** Pre-localized copy for {@link TensionCurveSection}; defaults match the web wording. */
export interface TensionCurveLabels {
  heading: string;
  blurb: string;
  run: string;
  rescore: string;
  busy: string;
  empty: string;
  noScores: string;
  lowTension: string;
}

const DEFAULT_LABELS: TensionCurveLabels = {
  heading: 'Tension curve',
  blurb:
    'A per-scene dramatic-intensity graph. Tap a point to jump to that scene.',
  run: 'Plot tension curve',
  rescore: 'Rescore',
  busy: 'Scoring scenes…',
  empty: 'Add some scenes first.',
  noScores: 'The AI returned no scores.',
  lowTension: 'Low-tension scenes:',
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
  sagsHead: { fontSize: 11, fontWeight: '500', color: '#374151' },
  sagRow: { flexDirection: 'row', flexWrap: 'wrap' },
  sagLink: { fontSize: 11, color: '#111827', textDecorationLine: 'underline' },
  sagNote: { fontSize: 11, color: '#525252' },
});

/**
 * The script's dramatic tension as a curve: a per-scene intensity (1-5) scored by AI, plotted in scene order.
 * Low points (≤2) are marked; tapping a point jumps to that scene. Native mirror of the web section (SVG via
 * react-native-svg).
 */
export function TensionCurveSection({
  host,
  onJumpTo,
  labels,
}: {
  host: ScriptEditorHost;
  onJumpTo(sceneId: string): void;
  labels?: Partial<TensionCurveLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const ai = useAiActions();
  const [result, setResult] = useState<TensionCurveResult | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const scenes = host.model.scenes();
  const headingOf = useMemo(
    () =>
      new Map(
        scenes.map(s => [String(s.id), s.headingText || 'Untitled scene'])
      ),
    [scenes]
  );

  const run = async () => {
    setMessage(null);
    const out = await runTensionCurve(ai, host);
    if (out.status === 'empty') {
      setMessage(l.empty);
      return;
    }
    if (out.status === 'ok') {
      setResult(out.result);
      if (out.result.scenes.length === 0) setMessage(l.noScores);
    }
  };

  const points = useMemo(() => {
    if (!result) return [];
    const byId = new Map(result.scenes.map(s => [s.sceneId, s]));
    const ordered = scenes
      .map(s => ({ sceneId: String(s.id), scored: byId.get(String(s.id)) }))
      .filter(p => p.scored);
    const n = ordered.length;
    const innerW = W - PAD.left - PAD.right;
    const innerH = H - PAD.top - PAD.bottom;
    return ordered.map((p, i) => ({
      sceneId: p.sceneId,
      intensity: p.scored!.intensity,
      note: p.scored!.note,
      x: PAD.left + (n <= 1 ? innerW / 2 : (i * innerW) / (n - 1)),
      y: PAD.top + ((5 - p.scored!.intensity) / 4) * innerH,
    }));
  }, [result, scenes]);

  const sags = points.filter(p => p.intensity <= 2);

  return (
    <View style={styles.root} testID='ai-tension-section'>
      <Text style={styles.heading}>{l.heading}</Text>
      <Text style={styles.blurb}>{l.blurb}</Text>
      <AiRunButton
        label={result ? l.rescore : l.run}
        busyLabel={l.busy}
        busy={ai.busy}
        disabled={!ai.available}
        onPress={() => void run()}
        testID='ai-tension-button'
      />
      <AiNotices ai={ai} showTestBanner={false} />
      {message ? (
        <Text style={styles.msg} accessibilityRole='text'>
          {message}
        </Text>
      ) : null}
      {points.length > 0 ? (
        <View style={styles.result} testID='ai-tension-result'>
          <Svg
            width='100%'
            height={H}
            viewBox={`0 0 ${W} ${H}`}
            accessibilityLabel='Tension curve'
          >
            {[1, 2, 3, 4, 5].map(lvl => {
              const y = PAD.top + ((5 - lvl) / 4) * (H - PAD.top - PAD.bottom);
              return (
                <Line
                  key={lvl}
                  x1={PAD.left}
                  y1={y}
                  x2={W - PAD.right}
                  y2={y}
                  stroke='#eee'
                  strokeWidth={1}
                />
              );
            })}
            <Polyline
              fill='none'
              stroke='#6366f1'
              strokeWidth={1.5}
              points={points.map(p => `${p.x},${p.y}`).join(' ')}
            />
            {points.map(p => (
              <Circle
                key={p.sceneId}
                cx={p.x}
                cy={p.y}
                r={5}
                fill={p.intensity <= 2 ? '#ef4444' : '#6366f1'}
                onPress={() => onJumpTo(p.sceneId)}
                accessibilityLabel={`${headingOf.get(p.sceneId) ?? ''} — intensity ${p.intensity}${p.note ? `: ${p.note}` : ''}`}
              />
            ))}
          </Svg>
          {sags.length > 0 ? (
            <View>
              <Text style={styles.sagsHead}>{l.lowTension}</Text>
              {sags.map(p => (
                <View key={p.sceneId} style={styles.sagRow}>
                  <Pressable
                    accessibilityRole='button'
                    testID='ai-tension-sag'
                    onPress={() => onJumpTo(p.sceneId)}
                  >
                    <Text
                      style={styles.sagLink}
                    >{`${headingOf.get(p.sceneId)} (${p.intensity})`}</Text>
                  </Pressable>
                  {p.note ? (
                    <Text style={styles.sagNote}>{` — ${p.note}`}</Text>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
