import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  checkSceneReview,
  useScreenwriter,
} from '@sudobility/screenwriter_lib';
import {
  REVIEW_KINDS,
  type ReviewKind,
  type SceneSummaryStatus,
} from '@sudobility/screenwriter_types';
import { GenerateScriptSection } from '../GenerateScriptSection';
import { SmartPasteSection } from '../SmartPasteSection';
import { LoglineSynopsisSection } from '../LoglineSynopsisSection';
import { TensionCurveSection } from '../TensionCurveSection';
import { ScriptBreakdownSection } from '../ScriptBreakdownSection';
import { RevisionSummarySection } from '../RevisionSummarySection';
import { AssistantSection } from '../AssistantSection';
import { AgentActSection } from '../AgentActSection';
import { ToneSection } from '../ToneSection';
import { AlternatesSection } from '../AlternatesSection';
import { PolishSceneSection } from '../PolishSceneSection';
import { StoryboardSection } from '../StoryboardSection';
import { InsertShotsSection } from '../InsertShotsSection';
import { AssignBeatSection } from '../AssignBeatSection';
import { ChipSelect } from '../ChipSelect';
import { AiRunButton } from '../AiRunButton';
import { CheckIcon } from '../../icons';
import {
  Progress,
  ReportView,
  SuggestionReview,
  type AiWizardCtx,
} from './shared';

export type AiGroup =
  'generate' | 'review' | 'polish' | 'analyze' | 'assistant';

export const GROUP_LABEL: Record<AiGroup, string> = {
  generate: 'Generate',
  review: 'Review',
  polish: 'Polish',
  analyze: 'Analyze',
  assistant: 'Assistant',
};

export const GROUP_ORDER: AiGroup[] = [
  'generate',
  'review',
  'polish',
  'analyze',
  'assistant',
];

export interface AiAction {
  id: string;
  group: AiGroup;
  title: string;
  blurb: string;
  keywords?: string[];
  /** The options screen body for this action. */
  Options: (props: { ctx: AiWizardCtx }) => ReactNode;
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  h3: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    color: '#6b7280',
  },
  blurb: { fontSize: 12, color: '#4b5563' },
  fieldLabel: { fontSize: 12, color: '#6b7280', marginBottom: 2 },
  note: { fontSize: 12, color: '#4b5563' },
  scope: { fontSize: 14, color: '#111827' },
  resultCard: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 6,
    backgroundColor: '#fff',
    padding: 8,
  },
  resultText: { fontSize: 12, color: '#111827' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  checkbox: {
    width: 16,
    height: 16,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: '#9ca3af',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: '#171717', borderColor: '#171717' },
  cancelNote: { fontSize: 12, color: '#6b7280' },
});

function Check({
  checked,
  onToggle,
  label,
  disabled,
}: {
  checked: boolean;
  onToggle(): void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      style={styles.checkRow}
      onPress={onToggle}
      disabled={disabled}
      accessibilityRole='checkbox'
      accessibilityState={{ checked, disabled }}
    >
      <View style={[styles.checkbox, checked ? styles.checkboxOn : null]}>
        {checked ? <CheckIcon size={11} color='#fff' /> : null}
      </View>
      <Text style={styles.note}>{label}</Text>
    </Pressable>
  );
}

// --- Custom actions (ported from the inline AiPanel logic): each runs on its own screen. ---

function CoverageReviewOptions({ ctx }: { ctx: AiWizardCtx }) {
  const { ai, host, documentId, scene } = ctx;
  const sw = useScreenwriter();
  const [reviewScope, setReviewScope] = useState<'script' | 'scene'>('script');
  const [summaries, setSummaries] = useState<SceneSummaryStatus[] | null>(null);
  const jobStatus = ai.job?.status;
  useEffect(() => {
    let on = true;
    sw.client
      .listSceneSummaries(documentId)
      .then(r => on && setSummaries(r.scenes))
      .catch(() => on && setSummaries([]));
    return () => {
      on = false;
    };
  }, [sw, documentId, jobStatus]);

  const allScenes = host.model
    .scenes()
    .map(s => ({ id: String(s.id), heading: s.headingText }));
  const sceneCheck = checkSceneReview(allScenes, scene?.id, summaries);
  const sceneScope = reviewScope === 'scene';
  const canReview = !sceneScope || (!!scene && sceneCheck.allowed);
  const job = ai.job;
  const activeTask =
    job?.status === 'queued' || job?.status === 'running' ? job?.task : null;
  const startReview = () =>
    void (sceneScope && scene
      ? ai.startReview(undefined, { sceneIds: [scene.id], storySoFar: true })
      : ai.startReview());

  let scopeNote: string;
  if (!scene) scopeNote = 'To review one scene, tap in it in the script first.';
  else if (sceneCheck.allowed)
    scopeNote = sceneScope
      ? `Reviews ${scene.heading || '(untitled scene)'} in full${
          sceneCheck.before > 0
            ? `, with the ${sceneCheck.before} scene${sceneCheck.before === 1 ? '' : 's'} before it as summaries`
            : ' (it is the first scene)'
        }. Costs far fewer credits than the complete script.${
          sceneCheck.outdated > 0
            ? ` ${sceneCheck.outdated} of those summaries ${sceneCheck.outdated === 1 ? 'is' : 'are'} from before the scene was last changed; a review of the complete script refreshes them.`
            : ''
        }`
      : `Current scene: ${scene.heading || '(untitled scene)'} can also be reviewed on its own.`;
  else if (summaries === null)
    scopeNote = 'Checking which scenes have a summary...';
  else
    scopeNote = `${scene.heading || '(untitled scene)'} cannot be reviewed on its own yet: ${sceneCheck.missing.length} of the ${sceneCheck.before} scene${
      sceneCheck.before === 1 ? '' : 's'
    } before it ${sceneCheck.missing.length === 1 ? 'has' : 'have'} no summary (first: scene ${sceneCheck.missing[0]?.position}, ${
      sceneCheck.missing[0]?.heading || 'untitled'
    }). Review the complete script once; that summarises every scene.`;

  return (
    <View style={styles.section}>
      <Text style={styles.h3}>Review</Text>
      <Text style={styles.blurb}>
        Coverage notes: summary, strengths, weaknesses and notes by scene.
      </Text>
      <View>
        <Text style={styles.fieldLabel}>What to review</Text>
        <ChipSelect
          accessibilityLabel='What to review'
          value={reviewScope}
          onChange={v => setReviewScope(v as 'script' | 'scene')}
          disabled={ai.busy}
          options={[
            { value: 'script', label: 'Complete script' },
            { value: 'scene', label: 'Current scene' },
          ]}
        />
      </View>
      <Text style={styles.note}>{scopeNote}</Text>
      <AiRunButton
        label={sceneScope ? 'Review this scene' : 'Review this script'}
        disabled={ai.busy || !canReview}
        onPress={startReview}
      />
      {activeTask === 'coverage' ? <Progress ai={ai} /> : null}
      {job?.task === 'coverage' && job.status === 'cancelled' ? (
        <Text style={styles.cancelNote}>Review cancelled.</Text>
      ) : null}
      {ai.report ? (
        <ReportView
          report={ai.report}
          createdAt={ai.reportCreatedAt}
          host={host}
          onJumpTo={ctx.onJumpTo}
        />
      ) : null}
    </View>
  );
}

function FocusedReviewOptions({ ctx }: { ctx: AiWizardCtx }) {
  const { ai, scene } = ctx;
  const [reviewKind, setReviewKind] = useState<ReviewKind>('character');
  const [focusScene, setFocusScene] = useState(false);
  const usable = ai.status?.available === true;
  const job = ai.job;
  const activeTask =
    job?.status === 'queued' || job?.status === 'running' ? job?.task : null;
  const startFocused = () =>
    void ai.startFocusedReview(
      reviewKind,
      focusScene && scene ? { sceneIds: [scene.id] } : undefined
    );
  const kindLabel = (k: string) =>
    k.charAt(0).toUpperCase() + k.slice(1).replace('-', ' ');

  return (
    <View style={styles.section}>
      <Text style={styles.h3}>Focused review</Text>
      <Text style={styles.blurb}>
        A targeted pass that files its findings as pending comments to triage in
        the Comments panel.
      </Text>
      <View>
        <Text style={styles.fieldLabel}>Review kind</Text>
        <ChipSelect
          accessibilityLabel='Review kind'
          value={reviewKind}
          onChange={v => setReviewKind(v as ReviewKind)}
          disabled={ai.busy}
          options={REVIEW_KINDS.map(k => ({ value: k, label: kindLabel(k) }))}
        />
      </View>
      {scene ? (
        <Check
          checked={focusScene}
          onToggle={() => setFocusScene(v => !v)}
          label='Only the current scene'
          disabled={ai.busy}
        />
      ) : null}
      <AiRunButton
        label={`Run ${reviewKind.replace('-', ' ')} review`}
        disabled={ai.busy || !usable}
        onPress={startFocused}
      />
      {activeTask === 'review' ? <Progress ai={ai} /> : null}
      {job?.task === 'review' && job.status === 'cancelled' ? (
        <Text style={styles.cancelNote}>Review cancelled.</Text>
      ) : null}
      {ai.reviewResult ? (
        <View style={styles.resultCard}>
          <Text style={[styles.resultText, { fontWeight: '500' }]}>
            {ai.reviewResult.count === 0
              ? 'No issues found — nothing to comment on.'
              : `Added ${ai.reviewResult.count} comment${ai.reviewResult.count === 1 ? '' : 's'} (${ai.reviewResult.reviewKind}). Open the Comments panel to triage them.`}
          </Text>
          {ai.reviewResult.summary ? (
            <Text
              style={[styles.resultText, { marginTop: 4, color: '#4b5563' }]}
            >
              {ai.reviewResult.summary}
            </Text>
          ) : null}
          {ai.reviewResult.verdict ? (
            <Text
              style={[styles.resultText, { marginTop: 4, color: '#6b7280' }]}
            >
              Verdict: {ai.reviewResult.verdict}
              {ai.reviewResult.verdictRationale
                ? ` — ${ai.reviewResult.verdictRationale}`
                : ''}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function PolishOptions({ ctx }: { ctx: AiWizardCtx }) {
  const { ai, scene } = ctx;
  const job = ai.job;
  const activeTask =
    job?.status === 'queued' || job?.status === 'running' ? job?.task : null;
  const startPolish = () =>
    scene && void ai.startPolish({ sceneIds: [scene.id] });
  return (
    <View style={styles.section}>
      <Text style={styles.h3}>Polish</Text>
      <Text style={styles.blurb}>
        Tighter dialogue, as suggestions you accept or reject one by one.
        Nothing changes until you accept.
      </Text>
      <Text style={styles.scope}>
        Scope: Current scene
        {scene
          ? `: ${scene.heading || '(untitled scene)'}`
          : ' (tap in the script to choose a scene)'}
      </Text>
      <AiRunButton
        label='Polish dialogue'
        disabled={ai.busy || !scene}
        onPress={startPolish}
      />
      {activeTask === 'polish.dialogue' ? <Progress ai={ai} /> : null}
      {job?.task === 'polish.dialogue' && job.status === 'cancelled' ? (
        <Text style={styles.cancelNote}>Polish cancelled.</Text>
      ) : null}
      {ai.polishFoundNothing ? (
        <Text style={styles.note}>
          The AI found nothing worth changing in that scene.
        </Text>
      ) : null}
      <SuggestionReview ctx={ctx} onRerun={startPolish} canRerun={!!scene} />
    </View>
  );
}

function TrimOptions({ ctx }: { ctx: AiWizardCtx }) {
  const { ai, scene } = ctx;
  const usable = ai.status?.available === true;
  const job = ai.job;
  const activeTask =
    job?.status === 'queued' || job?.status === 'running' ? job?.task : null;
  const startTrim = () =>
    void ai.startTrim(scene ? { sceneIds: [scene.id] } : undefined);
  return (
    <View style={styles.section}>
      <Text style={styles.h3}>Trim for length</Text>
      <Text style={styles.blurb}>
        Shorter versions of lines
        {scene ? ' in the current scene' : ' across the whole script'}, to cut
        page count. Review and accept each, like polish.
      </Text>
      <AiRunButton
        label={scene ? 'Trim the current scene' : 'Trim the script'}
        disabled={ai.busy || !usable}
        onPress={startTrim}
      />
      {activeTask === 'trim' ? <Progress ai={ai} /> : null}
      {job?.task === 'trim' && job.status === 'cancelled' ? (
        <Text style={styles.cancelNote}>Trim cancelled.</Text>
      ) : null}
      <SuggestionReview ctx={ctx} onRerun={startTrim} canRerun={usable} />
    </View>
  );
}

// --- The registry. Self-contained sections are rendered as-is; the four above are custom. ---

export const AI_ACTIONS: AiAction[] = [
  {
    id: 'generate',
    group: 'generate',
    title: 'Generate script',
    blurb: 'Write a draft script from a story you describe.',
    keywords: ['write', 'draft', 'create', 'story'],
    Options: ({ ctx }) => (
      <GenerateScriptSection host={ctx.host} onInserted={ctx.onJumpTo} />
    ),
  },
  {
    id: 'insert-shots',
    group: 'generate',
    title: 'Break scene into shots',
    blurb: 'Insert shooting-script SHOT headings for the camera setups.',
    keywords: [
      'shots',
      'shooting script',
      'camera',
      'coverage',
      'setups',
      'breakdown',
    ],
    Options: ({ ctx }) => (
      <InsertShotsSection
        host={ctx.host}
        scene={ctx.scene}
        onJumpTo={ctx.onJumpTo}
      />
    ),
  },
  {
    id: 'storyboard',
    group: 'generate',
    title: 'Generate storyboard',
    blurb: "Draw line-art storyboard frames for the current scene's shots.",
    keywords: [
      'storyboard',
      'frames',
      'shots',
      'line art',
      'images',
      'visual',
      'scene',
    ],
    Options: ({ ctx }) => (
      <StoryboardSection
        host={ctx.host}
        documentId={ctx.documentId}
        scene={ctx.scene}
        onView={ctx.onViewStoryboard}
      />
    ),
  },
  {
    id: 'assign-beat',
    group: 'analyze',
    title: 'Assign scenes to beats',
    blurb: 'Let the AI assign each scene to the story beat it serves.',
    keywords: ['beat', 'beats', 'structure', 'beat sheet', 'assign', 'outline'],
    Options: ({ ctx }) => (
      <AssignBeatSection host={ctx.host} scene={ctx.scene} />
    ),
  },
  {
    id: 'smart-paste',
    group: 'generate',
    title: 'Smart paste',
    blurb: 'Turn pasted text into characters, a formatted script, or plots.',
    keywords: ['paste', 'import', 'clipboard', 'characters', 'plots'],
    Options: ({ ctx }) => (
      <SmartPasteSection
        host={ctx.host}
        scene={ctx.scene}
        onInserted={ctx.onJumpTo}
        readClipboard={ctx.readClipboard}
      />
    ),
  },
  {
    id: 'review',
    group: 'review',
    title: 'Coverage review',
    blurb: 'Summary, strengths, weaknesses and notes by scene.',
    keywords: ['coverage', 'notes', 'feedback', 'verdict'],
    Options: CoverageReviewOptions,
  },
  {
    id: 'focused-review',
    group: 'review',
    title: 'Focused review',
    blurb: 'A targeted pass (character, pacing, visual…) filed as comments.',
    keywords: [
      'character',
      'pacing',
      'visual',
      'continuity',
      'loose end',
      'comments',
    ],
    Options: FocusedReviewOptions,
  },
  {
    id: 'breakdown',
    group: 'review',
    title: 'Script breakdown',
    blurb: 'Production elements (props, cast, locations…) by scene.',
    keywords: ['production', 'props', 'cast', 'elements'],
    Options: ({ ctx }) => (
      <ScriptBreakdownSection host={ctx.host} onJumpTo={ctx.onJumpTo} />
    ),
  },
  {
    id: 'tension',
    group: 'review',
    title: 'Tension curve',
    blurb: 'Plot the dramatic tension across the scenes and spot sags.',
    keywords: ['pacing', 'curve', 'drama', 'structure'],
    Options: ({ ctx }) => (
      <TensionCurveSection host={ctx.host} onJumpTo={ctx.onJumpTo} />
    ),
  },
  {
    id: 'polish',
    group: 'polish',
    title: 'Polish dialogue',
    blurb: 'Tighter dialogue in the current scene, accepted one by one.',
    keywords: ['dialogue', 'tighten', 'suggestions'],
    Options: PolishOptions,
  },
  {
    id: 'trim',
    group: 'polish',
    title: 'Trim for length',
    blurb: 'Shorter versions of lines to cut page count.',
    keywords: ['shorten', 'cut', 'length', 'pages'],
    Options: TrimOptions,
  },
  {
    id: 'polish-scene',
    group: 'polish',
    title: 'Polish scene',
    blurb: "Rework the current scene using the characters' skeletons.",
    keywords: ['scene', 'rewrite', 'skeleton'],
    Options: ({ ctx }) => (
      <PolishSceneSection host={ctx.host} scene={ctx.scene} />
    ),
  },
  {
    id: 'tone',
    group: 'polish',
    title: 'Tone',
    blurb: 'Shift the tone of a scene (darker, lighter, funnier…).',
    keywords: ['mood', 'style', 'voice'],
    Options: ({ ctx }) => (
      <ToneSection
        host={ctx.host}
        sceneId={ctx.scene?.id}
        onJumpTo={ctx.onJumpTo}
      />
    ),
  },
  {
    id: 'alternates',
    group: 'polish',
    title: 'Alternate lines',
    blurb: 'Offer alternate takes on a selected line of dialogue.',
    keywords: ['variations', 'options', 'line', 'dialogue'],
    Options: ({ ctx }) => (
      <AlternatesSection host={ctx.host} onJumpTo={ctx.onJumpTo} />
    ),
  },
  {
    id: 'logline',
    group: 'analyze',
    title: 'Logline & synopsis',
    blurb: 'Turn the script into a logline, synopsis and treatment.',
    keywords: ['pitch', 'summary', 'treatment'],
    Options: ({ ctx }) => <LoglineSynopsisSection host={ctx.host} />,
  },
  {
    id: 'revision',
    group: 'analyze',
    title: 'Revision summary',
    blurb: 'Summarize what changed since the last revision.',
    keywords: ['changes', 'diff', 'history'],
    Options: ({ ctx }) => (
      <RevisionSummarySection documentId={ctx.documentId} host={ctx.host} />
    ),
  },
  {
    id: 'assistant',
    group: 'assistant',
    title: 'Assistant',
    blurb: 'Ask the AI about the script in your own words.',
    keywords: ['chat', 'ask', 'question', 'help'],
    Options: ({ ctx }) => (
      <AssistantSection host={ctx.host} onJumpTo={ctx.onJumpTo} />
    ),
  },
  {
    id: 'agent',
    group: 'assistant',
    title: 'Agent act',
    blurb: 'Let the AI take multi-step actions on the script.',
    keywords: ['automate', 'steps', 'act', 'tasks'],
    Options: ({ ctx }) => (
      <AgentActSection host={ctx.host} onJumpTo={ctx.onJumpTo} />
    ),
  },
];

export function actionById(id: string): AiAction | undefined {
  return AI_ACTIONS.find(a => a.id === id);
}

/** Filter + group the actions for the list screen. */
export function useFilteredGroups(
  query: string
): { group: AiGroup; actions: AiAction[] }[] {
  return useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (a: AiAction) =>
      !q ||
      a.title.toLowerCase().includes(q) ||
      a.blurb.toLowerCase().includes(q) ||
      (a.keywords ?? []).some(k => k.includes(q)) ||
      GROUP_LABEL[a.group].toLowerCase().includes(q);
    return GROUP_ORDER.map(group => ({
      group,
      actions: AI_ACTIONS.filter(a => a.group === group && match(a)),
    })).filter(g => g.actions.length > 0);
  }, [query]);
}
