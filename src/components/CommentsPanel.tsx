import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  useEditorSelection,
  type ScriptEditorHost,
} from '@sudobility/writing_ui_rn';
import {
  REVIEW_CATEGORIES,
  type AiNote,
  type ReviewCategory,
  type Severity,
} from '@sudobility/screenwriter_types';
import { fixAllTodosWithAi } from '@sudobility/screenwriter_lib';
import { useModelTick } from '../hooks/useModelTick';
import { useAiActions } from '../hooks/useAiActions';
import { ChipSelect } from './ChipSelect';
import { AiNotices } from './AiNotices';
import { NoteFixes } from './NoteFixes';

type Note = ReturnType<ScriptEditorHost['model']['notes']>[number];
type Scene = ReturnType<ScriptEditorHost['model']['scenes']>[number];

type AddAnchor =
  | { kind: 'scene'; elementId: string }
  | { kind: 'element'; elementId: string }
  | {
      kind: 'range';
      range: {
        anchor: { elementId: string; offset: number };
        head: { elementId: string; offset: number };
      };
    };

const SOURCE_LABEL: Record<string, string> = {
  ai: 'AI review',
  writer: 'Writer',
  member: 'Reviewer',
};
const STATUS_LABEL: Record<string, string> = {
  pending: 'Pending',
  todo: 'TODO',
  rejected: 'Rejected',
  completed: 'Done',
};

const when = (ms: number | null | undefined): string =>
  ms ? new Date(ms).toLocaleString() : '';

const styles = StyleSheet.create({
  root: { gap: 10 },
  count: { fontSize: 12, color: '#737373' },
  composer: {
    gap: 6,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 6,
    padding: 8,
  },
  on: { fontSize: 11, color: '#737373' },
  textarea: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    padding: 8,
    fontSize: 12,
    minHeight: 44,
    textAlignVertical: 'top',
    backgroundColor: '#ffffff',
    color: '#111827',
  },
  primary: {
    alignSelf: 'flex-start',
    backgroundColor: '#171717',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  primaryText: { color: '#ffffff', fontSize: 13, fontWeight: '600' },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  empty: { fontSize: 12, color: '#9ca3af' },
  batchBox: {
    gap: 6,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 6,
    padding: 8,
  },
  btn: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  btnText: { fontSize: 12, color: '#111827' },
  sceneHead: { fontSize: 12, fontWeight: '500', color: '#374151' },
  group: { gap: 6 },
  card: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 6,
    padding: 8,
    gap: 2,
  },
  cardRetired: {
    borderColor: '#e5e7eb',
    backgroundColor: '#fafafa',
    opacity: 0.75,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  badge: {
    fontSize: 10,
    fontWeight: '500',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  badgeSource: { backgroundColor: '#ede9fe', color: '#5b21b6' },
  badgeCat: { backgroundColor: '#f3f4f6', color: '#374151' },
  badgeSev: { backgroundColor: '#fef3c7', color: '#92400e' },
  badgeStatus: { marginLeft: 'auto', color: '#737373', fontSize: 10 },
  title: { fontSize: 13, fontWeight: '600', color: '#111827' },
  body: { fontSize: 12, color: '#111827' },
  suggestion: {
    fontSize: 11,
    color: '#374151',
    backgroundColor: '#fafafa',
    borderRadius: 4,
    padding: 6,
    marginTop: 2,
  },
  meta: { fontSize: 10, color: '#9ca3af', marginTop: 2 },
  replies: {
    marginTop: 4,
    borderLeftWidth: 2,
    borderLeftColor: '#e5e7eb',
    paddingLeft: 8,
    gap: 4,
  },
  replyBody: { fontSize: 12, color: '#374151' },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
    alignItems: 'center',
  },
  replyRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 4,
    alignItems: 'center',
  },
  replyInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 12,
    backgroundColor: '#ffffff',
    color: '#111827',
  },
});

export interface CommentsPanelProps {
  host: ScriptEditorHost;
  onJumpTo(sceneId: string): void;
  /** Whether the viewer may triage comments (owner/manager). Members add/reply only. */
  canTriage?: boolean;
  /** Resolve a uid to a display name; falls back to the uid. */
  authorName?: (uid: string) => string;
}

/**
 * Structured comments on the script (AI review, the writer, or org members). Reads the live `notes` model and writes
 * through the writing_core `note.*` commands, so a comment merges collaboratively like any edit. Native mirror of the
 * web `CommentsPanel`.
 */
export function CommentsPanel({
  host,
  onJumpTo,
  canTriage = true,
  authorName,
}: CommentsPanelProps) {
  useModelTick(host);
  const selection = useEditorSelection(host);
  const [draft, setDraft] = useState('');
  const [draftCategory, setDraftCategory] = useState<ReviewCategory>('other');
  const [draftSuggestion, setDraftSuggestion] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [replyFor, setReplyFor] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [aiFor, setAiFor] = useState<string | null>(null);
  const ai = useAiActions();
  const [batching, setBatching] = useState(false);
  const [batchMsg, setBatchMsg] = useState<string | null>(null);

  const scenes = host.model.scenes();
  const notes = host.model.notes();
  const name = (uid: string) => authorName?.(uid) ?? uid;

  const sceneForElement = useMemo(() => {
    const m = new Map<string, Scene>();
    for (const s of scenes) for (const id of s.elementIds) m.set(id, s);
    return m;
  }, [scenes]);

  const run = (id: string, params: unknown) =>
    host.execute([{ id, params }], { kind: 'local-command' });
  const setStatus = (
    noteId: string,
    status: 'pending' | 'todo' | 'rejected' | 'completed'
  ) => run('note.setStatus', { noteId, status });

  const target = useMemo((): { anchor: AddAnchor; label: string } | null => {
    if (!selection) return null;
    const { anchor: a, head: h } = selection;
    const collapsed = a.elementId === h.elementId && a.offset === h.offset;
    if (collapsed) {
      const scene = scenes.find(s => s.id === a.elementId);
      if (scene)
        return {
          anchor: { kind: 'scene', elementId: a.elementId },
          label: `Scene — ${scene.headingText || 'untitled'}`,
        };
      const inScene = sceneForElement.get(a.elementId);
      return {
        anchor: { kind: 'element', elementId: a.elementId },
        label: inScene
          ? `A line in ${inScene.headingText || 'a scene'}`
          : 'A line',
      };
    }
    return {
      anchor: { kind: 'range', range: { anchor: a, head: h } },
      label: 'Selected text',
    };
  }, [selection, scenes, sceneForElement]);

  const isVisible = (n: Note) =>
    showHistory || n.status === 'pending' || n.status === 'todo';

  const sceneOf = (n: Note): Scene | undefined => {
    if (n.anchor.kind === 'scene') {
      const headingId = n.anchor.elementId;
      return scenes.find(s => s.id === headingId);
    }
    if (n.anchor.kind === 'element')
      return sceneForElement.get(n.anchor.elementId);
    return undefined;
  };

  const groups = useMemo(() => {
    const byScene = new Map<string, { scene: Scene; notes: Note[] }>();
    const other: Note[] = [];
    for (const n of notes) {
      if (!isVisible(n)) continue;
      const scene = sceneOf(n);
      if (scene) {
        const g = byScene.get(scene.id) ?? { scene, notes: [] };
        g.notes.push(n);
        byScene.set(scene.id, g);
      } else other.push(n);
    }
    return {
      ordered: [...byScene.values()].sort(
        (x, y) => x.scene.index - y.scene.index
      ),
      other,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notes, scenes, sceneForElement, showHistory]);

  const activeCount = notes.filter(
    n => n.status === 'pending' || n.status === 'todo'
  ).length;
  const todoCount = notes.filter(n => n.status === 'todo').length;

  const add = () => {
    if (!target || !draft.trim()) return;
    run('note.add', {
      anchor: target.anchor,
      body: draft.trim(),
      category: draftCategory,
      source: canTriage ? 'writer' : 'member',
      ...(draftSuggestion.trim() ? { suggestion: draftSuggestion.trim() } : {}),
    });
    setDraft('');
    setDraftSuggestion('');
  };

  const sendReply = (noteId: string) => {
    if (!replyDraft.trim()) return;
    run('note.reply', { noteId, body: replyDraft.trim() });
    setReplyDraft('');
    setReplyFor(null);
  };

  const asAiNote = (n: Note, sceneId: string | null): AiNote => {
    const elementId =
      n.anchor.kind === 'element' ? String(n.anchor.elementId) : undefined;
    return {
      id: n.id,
      title: n.title || n.category,
      body: n.body.plain,
      category: n.category as ReviewCategory,
      severity: (n.severity ?? 'moderate') as Severity,
      suggestion: n.suggestion?.plain ?? null,
      anchors: sceneId
        ? [{ sceneId, ...(elementId ? { elementId } : {}), contentHash: '' }]
        : [],
    };
  };

  const fixAllTodos = async () => {
    const todos = host.model.notes({ status: 'todo' });
    if (todos.length === 0) return;
    setBatching(true);
    setBatchMsg(null);
    try {
      const r = await fixAllTodosWithAi(ai, host);
      if (!r.interrupted)
        setBatchMsg(
          `Fixed ${r.fixed} TODO${r.fixed === 1 ? '' : 's'} with AI${r.skipped ? `, left ${r.skipped} that need a manual change` : ''}. Undo from the editor if needed.`
        );
    } finally {
      setBatching(false);
    }
  };

  const retired = (n: Note) =>
    n.status === 'completed' || n.status === 'rejected';

  const Card = ({ n, sceneId }: { n: Note; sceneId: string | null }) => (
    <View
      style={[styles.card, retired(n) ? styles.cardRetired : null]}
      testID='comment'
    >
      <View style={styles.badges}>
        <Text style={[styles.badge, styles.badgeSource]}>
          {SOURCE_LABEL[n.source] ?? n.source}
        </Text>
        <Text style={[styles.badge, styles.badgeCat]}>{n.category}</Text>
        {n.severity && n.severity !== 'praise' ? (
          <Text style={[styles.badge, styles.badgeSev]}>{n.severity}</Text>
        ) : null}
        <Text style={styles.badgeStatus}>
          {STATUS_LABEL[n.status] ?? n.status}
        </Text>
      </View>
      {n.title ? <Text style={styles.title}>{n.title}</Text> : null}
      <Text style={styles.body}>{n.body.plain}</Text>
      {n.suggestion?.plain ? (
        <Text style={styles.suggestion}>
          <Text style={{ fontWeight: '600', color: '#525252' }}>
            Suggestion:{' '}
          </Text>
          {n.suggestion.plain}
        </Text>
      ) : null}
      <Text style={styles.meta}>
        {name(n.authorUid)}
        {n.createdAt ? ` · ${when(n.createdAt)}` : ''}
      </Text>
      {n.replies.length > 0 ? (
        <View style={styles.replies}>
          {n.replies.map(r => (
            <View key={r.id}>
              <Text style={styles.replyBody}>{r.body.plain}</Text>
              <Text style={styles.meta}>
                {name(r.authorUid)}
                {r.createdAt ? ` · ${when(r.createdAt)}` : ''}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.actions}>
        {sceneId ? (
          <Pressable style={styles.btn} onPress={() => onJumpTo(sceneId)}>
            <Text style={styles.btnText}>Jump</Text>
          </Pressable>
        ) : null}
        <Pressable
          style={styles.btn}
          onPress={() => {
            setReplyFor(replyFor === n.id ? null : n.id);
            setReplyDraft('');
          }}
        >
          <Text style={styles.btnText}>Reply</Text>
        </Pressable>
        {canTriage && n.status === 'pending' ? (
          <Pressable
            style={styles.btn}
            testID='comment-confirm'
            onPress={() => setStatus(n.id, 'todo')}
          >
            <Text style={styles.btnText}>Confirm</Text>
          </Pressable>
        ) : null}
        {canTriage && (n.status === 'pending' || n.status === 'todo') ? (
          <>
            <Pressable
              style={styles.btn}
              testID='comment-complete'
              onPress={() => setStatus(n.id, 'completed')}
            >
              <Text style={styles.btnText}>Complete</Text>
            </Pressable>
            <Pressable
              style={styles.btn}
              testID='comment-reject'
              onPress={() => setStatus(n.id, 'rejected')}
            >
              <Text style={styles.btnText}>Reject</Text>
            </Pressable>
            <Pressable
              style={styles.btn}
              testID='comment-ai'
              onPress={() => setAiFor(aiFor === n.id ? null : n.id)}
            >
              <Text style={styles.btnText}>
                {aiFor === n.id ? 'Hide AI' : 'Fix with AI'}
              </Text>
            </Pressable>
          </>
        ) : null}
        {canTriage && retired(n) ? (
          <Pressable
            style={styles.btn}
            testID='comment-reopen'
            onPress={() => setStatus(n.id, 'pending')}
          >
            <Text style={styles.btnText}>Reopen</Text>
          </Pressable>
        ) : null}
      </View>
      {replyFor === n.id ? (
        <View style={styles.replyRow}>
          <TextInput
            style={styles.replyInput}
            value={replyDraft}
            onChangeText={setReplyDraft}
            placeholder='Reply…'
            placeholderTextColor='#9ca3af'
            onSubmitEditing={() => sendReply(n.id)}
          />
          <Pressable
            style={styles.btn}
            disabled={!replyDraft.trim()}
            onPress={() => sendReply(n.id)}
          >
            <Text style={styles.btnText}>Send</Text>
          </Pressable>
        </View>
      ) : null}
      {aiFor === n.id && (n.status === 'pending' || n.status === 'todo') ? (
        <NoteFixes
          host={host}
          note={asAiNote(n, sceneId)}
          sceneId={sceneId ?? undefined}
          onJumpTo={onJumpTo}
          onApplied={() => {
            setStatus(n.id, 'completed');
            setAiFor(null);
          }}
        />
      ) : null}
    </View>
  );

  return (
    <View style={styles.root} testID='comments-panel'>
      <Text style={styles.count} testID='comments-count'>
        {activeCount} open{todoCount ? `, ${todoCount} TODO` : ''}
      </Text>

      <View style={styles.composer}>
        <Text style={styles.on}>
          {target
            ? `On: ${target.label}`
            : 'Place your cursor in the script, or select text, to comment.'}
        </Text>
        <ChipSelect
          options={REVIEW_CATEGORIES as unknown as string[]}
          value={draftCategory}
          onChange={v => setDraftCategory(v as ReviewCategory)}
          disabled={!target}
          accessibilityLabel='Comment category'
          testID='comment-category'
        />
        <TextInput
          style={styles.textarea}
          testID='comment-draft'
          multiline
          value={draft}
          onChangeText={setDraft}
          placeholder='Comment…'
          placeholderTextColor='#9ca3af'
          editable={!!target}
        />
        <TextInput
          style={styles.textarea}
          testID='comment-suggestion'
          multiline
          value={draftSuggestion}
          onChangeText={setDraftSuggestion}
          placeholder='Suggestion (optional, concrete action)…'
          placeholderTextColor='#9ca3af'
          editable={!!target}
        />
        <Pressable
          style={[
            styles.primary,
            !target || !draft.trim() ? { opacity: 0.5 } : null,
          ]}
          testID='comment-add'
          disabled={!target || !draft.trim()}
          onPress={add}
        >
          <Text style={styles.primaryText}>Add comment</Text>
        </Pressable>
      </View>

      <Pressable
        style={styles.historyRow}
        onPress={() => setShowHistory(s => !s)}
      >
        <Text style={styles.btnText}>
          {showHistory ? '☑' : '☐'} Show completed & rejected
        </Text>
      </Pressable>

      {canTriage && (todoCount > 0 || batchMsg) ? (
        <View style={styles.batchBox}>
          {todoCount > 0 ? (
            <Pressable
              style={styles.btn}
              testID='comment-fix-all-todos'
              disabled={batching || !ai.available}
              onPress={() => void fixAllTodos()}
            >
              <Text style={styles.btnText}>
                {batching
                  ? 'Fixing TODOs…'
                  : `Fix all ${todoCount} TODO${todoCount === 1 ? '' : 's'} with AI`}
              </Text>
            </Pressable>
          ) : null}
          <AiNotices ai={ai} showTestBanner={false} />
          {batchMsg ? (
            <Text style={styles.on} testID='comment-fix-all-result'>
              {batchMsg}
            </Text>
          ) : null}
        </View>
      ) : null}

      {groups.ordered.length === 0 && groups.other.length === 0 ? (
        <Text style={styles.empty}>
          No comments{showHistory ? '' : ' to review'} yet.
        </Text>
      ) : null}

      {groups.ordered.map(g => (
        <View key={g.scene.id} style={styles.group}>
          <Pressable onPress={() => onJumpTo(g.scene.id)}>
            <Text style={styles.sceneHead}>
              {g.scene.number ? `${g.scene.number}. ` : ''}
              {g.scene.headingText || 'Untitled scene'}
            </Text>
          </Pressable>
          {g.notes.map(n => (
            <Card key={n.id} n={n} sceneId={g.scene.id} />
          ))}
        </View>
      ))}

      {groups.other.length > 0 ? (
        <View style={styles.group}>
          <Text style={styles.sceneHead}>Whole script</Text>
          {groups.other.map(n => (
            <Card key={n.id} n={n} sceneId={null} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
