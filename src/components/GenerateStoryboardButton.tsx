import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { FormModal } from '@sudobility/components-rn';
import { useScreenwriter } from '@sudobility/screenwriter_lib';
import {
  useEditorSelection,
  type ScriptEditorHost,
} from '@sudobility/writing_ui_rn';
import {
  applyShotStoryboard,
  readSceneForShots,
  runStoryboardFromShot,
  shotsForScene,
  type StoryboardScene,
} from '@sudobility/screenwriter_lib';
import { useAiActions } from '../hooks/useAiActions';
import { useModelTick } from '../hooks/useModelTick';
import { AiNotices } from './AiNotices';
import { IconButton } from './IconButton';
import { Squares2X2Icon } from '../icons';

/** Pre-localized copy for {@link GenerateStoryboardButton}; defaults match the web wording. */
export interface GenerateStoryboardLabels {
  action: string;
  title: string;
  scene: string;
  untitled: string;
  needsShots: string;
  willBoard: (n: number) => string;
  instructions: string;
  instructionsPlaceholder: string;
  generate: string;
  generating: string;
}

const DEFAULT_LABELS: GenerateStoryboardLabels = {
  action: "Generate storyboards for this scene's shots",
  title: 'Generate storyboards',
  scene: 'Scene:',
  untitled: '(untitled scene)',
  needsShots:
    'This scene has no shots yet. Break it into SHOTs first (the “Break scene into shots” AI action), then storyboard them.',
  willBoard: n =>
    `${n} shot${n === 1 ? '' : 's'} will be boarded (each shot's existing storyboard is replaced).`,
  instructions: 'Additional instructions (optional)',
  instructionsPlaceholder: 'Mood, framing notes, what to emphasise…',
  generate: 'Generate storyboards',
  generating: 'Generating…',
};

const styles = StyleSheet.create({
  body: { gap: 12, padding: 4 },
  scene: { fontSize: 13, color: '#374151' },
  sceneName: { fontWeight: '600', color: '#111827' },
  warn: { fontSize: 13, color: '#b45309' },
  count: { fontSize: 13, color: '#525252' },
  fieldLabel: { fontSize: 13, color: '#374151', marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 6,
    padding: 8,
    fontSize: 13,
    color: '#111827',
    minHeight: 64,
  },
});

/**
 * Script-toolbar action — native mirror of the web `GenerateStoryboardButton`. Opens a dialog to generate
 * line-art storyboards for every SHOT in the scene at the caret (the scene must have shots first). Generating
 * replaces each shot's existing storyboard.
 */
export function GenerateStoryboardButton({
  host,
  documentId,
  onGenerated,
  labels,
}: {
  host: ScriptEditorHost;
  documentId: string;
  onGenerated?(sceneId: string): void;
  labels?: Partial<GenerateStoryboardLabels>;
}) {
  useModelTick(host);
  const l = { ...DEFAULT_LABELS, ...labels };
  const sw = useScreenwriter();
  const ai = useAiActions();
  const selection = useEditorSelection(host);
  const scene = selection?.head.elementId
    ? host.model.sceneOf(selection.head.elementId as never)
    : null;
  const sceneId = scene ? String(scene.id) : null;
  const [open, setOpen] = useState(false);
  const [instructions, setInstructions] = useState('');
  const [busy, setBusy] = useState(false);
  const shots = sceneId ? shotsForScene(host, sceneId) : [];

  const run = async () => {
    if (!sceneId) return;
    const read = readSceneForShots(host, sceneId);
    if (!read) return;
    setBusy(true);
    try {
      const ctx: StoryboardScene = {
        heading: read.heading || undefined,
        elements: read.elements,
      };
      const trimmed = instructions.trim() || undefined;
      for (const shot of shots) {
        const out = await runStoryboardFromShot(ai, shot, ctx, trimmed);
        if (out.status !== 'ok') return;
        await applyShotStoryboard(
          sw,
          host,
          documentId,
          shot.id,
          shot.label || `Shot ${shot.number}`,
          out.result,
          ctx,
          trimmed
        );
      }
      setOpen(false);
      setInstructions('');
      onGenerated?.(sceneId);
    } finally {
      setBusy(false);
    }
  };

  const working = busy || ai.busy;
  return (
    <>
      <IconButton
        icon={Squares2X2Icon}
        label={l.action}
        disabled={!sceneId}
        testID='generate-storyboard'
        onPress={() => setOpen(true)}
      />
      <FormModal
        visible={open}
        title={l.title}
        onClose={() => !working && setOpen(false)}
        actions={[
          {
            label: working ? l.generating : l.generate,
            onPress: () => void run(),
            loading: working,
            disabled:
              working || !sceneId || shots.length === 0 || !ai.available,
            variant: 'primary',
          },
        ]}
      >
        <View style={styles.body}>
          <Text style={styles.scene}>
            {l.scene}{' '}
            <Text style={styles.sceneName}>
              {scene?.headingText || l.untitled}
            </Text>
          </Text>
          {shots.length === 0 ? (
            <Text style={styles.warn} testID='generate-storyboard-needs-shots'>
              {l.needsShots}
            </Text>
          ) : (
            <>
              <Text style={styles.count}>{l.willBoard(shots.length)}</Text>
              <View>
                <Text style={styles.fieldLabel}>{l.instructions}</Text>
                <TextInput
                  style={styles.input}
                  multiline
                  value={instructions}
                  onChangeText={setInstructions}
                  placeholder={l.instructionsPlaceholder}
                  testID='generate-storyboard-instructions'
                />
              </View>
            </>
          )}
          <AiNotices ai={ai} showTestBanner={false} />
        </View>
      </FormModal>
    </>
  );
}
