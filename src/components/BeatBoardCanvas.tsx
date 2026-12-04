import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';
import type { ScriptEditorHost } from '@sudobility/writing_ui_rn';
import {
  beatLinks,
  beatsList,
  createBeat,
  linkBeats,
  unlinkBeat,
  updateBeat,
} from '@sudobility/screenwriter_lib';
import { useModelTick } from '../hooks/useModelTick';
import * as icons from '../icons';

/**
 * The beats flowchart board — native mirror of `@sudobility/screenwriter_ui`'s `BeatBoardCanvas`. Beat nodes are
 * positioned by each beat's `board` geometry, with `beatLinks` drawn as curved arrows showing dependencies.
 *
 * RN adaptations of the web pointer interactions (flagged):
 *  - **Move a node:** drag its body (core `PanResponder`); the new geometry is saved on release. (Same as web.)
 *  - **Edit a beat:** tap its body (no drag) → inline title/description editor. (Same as web.)
 *  - **Create a dependency:** the web drags from a node's right port onto another node. RN has no cross-node
 *    HTML5 drag, so tap a node's right (OUT) port to enter *link mode* (the node highlights), then tap the
 *    target node — `beat.link` de-dupes. Tap bare canvas to cancel. (Same capability, tap-based.)
 *  - **Delete a dependency:** tap an arrow to select it, then the toolbar "Delete link" (RN has no Delete key).
 */
const NODE_W = 184;
const NODE_H = 96;
const BOARD_W = 2200;
const BOARD_H = 1500;

/** A cubic-bezier path from the out port (a) to the in port (b): leaves to the right, arrives from the left. */
function linkPath(
  a: { x: number; y: number },
  b: { x: number; y: number }
): string {
  const dx = Math.max(40, Math.abs(b.x - a.x) * 0.5);
  return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`;
}

interface Pos {
  x: number;
  y: number;
}

export interface BeatBoardCanvasProps {
  host: ScriptEditorHost;
  labels?: Partial<BeatBoardLabels>;
}
export interface BeatBoardLabels {
  empty: string;
  emptyHint: string;
  addBeat: string;
  deleteLink: string;
  hint: string;
  untitled: string;
  titlePlaceholder: string;
  bodyPlaceholder: string;
  save: string;
  cancel: string;
}
const DEFAULTS: BeatBoardLabels = {
  empty: 'No beats yet.',
  emptyHint:
    'Add a beat here (or start from a template in the Beats list), then arrange them and tap a beat’s right connector, then another beat, to show dependencies.',
  addBeat: 'Beat',
  deleteLink: 'Delete link',
  hint: 'Tap a beat’s right › then another beat to add a dependency. Tap a beat to edit it; tap an arrow then Delete link.',
  untitled: '(untitled beat)',
  titlePlaceholder: 'Beat title',
  bodyPlaceholder: 'Description',
  save: 'Save',
  cancel: 'Cancel',
};

export function BeatBoardCanvas({ host, labels }: BeatBoardCanvasProps) {
  useModelTick(host);
  const t = { ...DEFAULTS, ...labels };
  const beats = beatsList(host);
  const links = beatLinks(host);

  const [linkFrom, setLinkFrom] = useState<string | null>(null);
  const [selectedLink, setSelectedLink] = useState<string | null>(null);
  const [editingBeat, setEditingBeat] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    title: string;
    body: string;
  } | null>(null);
  // Live positions during a drag (committed to the model on release); seeded from board geometry.
  const [livePos, setLivePos] = useState<Record<string, Pos>>({});

  useEffect(() => {
    if (selectedLink && !links.some(l => l.id === selectedLink))
      setSelectedLink(null);
  }, [links, selectedLink]);

  const positioned = beats.map((b, i) => {
    const base: Pos = {
      x: b.board?.x ?? 40 + (i % 4) * (NODE_W + 70),
      y: b.board?.y ?? 40 + Math.floor(i / 4) * (NODE_H + 70),
    };
    return { beat: b, ...(livePos[b.id] ?? base) };
  });
  const posById = new Map(positioned.map(p => [p.beat.id, { x: p.x, y: p.y }]));
  const outPort = (id: string) => {
    const p = posById.get(id);
    return p ? { x: p.x + NODE_W, y: p.y + NODE_H / 2 } : { x: 0, y: 0 };
  };
  const inPort = (id: string) => {
    const p = posById.get(id);
    return p ? { x: p.x, y: p.y + NODE_H / 2 } : { x: 0, y: 0 };
  };

  const removeSelected = () => {
    if (selectedLink) {
      unlinkBeat(host, selectedLink);
      setSelectedLink(null);
    }
  };
  const openEditor = (beatId: string) => {
    const b = beatsList(host).find(x => x.id === beatId);
    setEditingBeat(beatId);
    setEditDraft({ title: b?.title ?? '', body: b?.body ?? '' });
  };
  const commitEditor = () => {
    if (editingBeat && editDraft)
      updateBeat(host, editingBeat, {
        title: editDraft.title,
        body: editDraft.body,
      });
    setEditingBeat(null);
    setEditDraft(null);
  };
  const cancelEditor = () => {
    setEditingBeat(null);
    setEditDraft(null);
  };
  const onAddBeat = () => {
    const before = new Set(beatsList(host).map(b => b.id));
    createBeat(host, { title: 'New beat' });
    const added = beatsList(host).find(b => !before.has(b.id));
    if (added) openEditor(added.id);
  };

  const onNodeTap = (beatId: string) => {
    if (linkFrom && linkFrom !== beatId) {
      linkBeats(host, linkFrom, beatId); // beat.link de-dupes from→to
      setLinkFrom(null);
      return;
    }
    if (linkFrom === beatId) {
      setLinkFrom(null);
      return;
    }
    setSelectedLink(null);
    openEditor(beatId);
  };
  const onPortTap = (beatId: string) => {
    setSelectedLink(null);
    setLinkFrom(cur => (cur === beatId ? null : beatId));
  };
  const onNodeMoved = (beatId: string, pos: Pos) => {
    updateBeat(host, beatId, {
      board: {
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        w: NODE_W,
        h: NODE_H,
        z: 1,
      },
    });
    setLivePos(cur => {
      const next = { ...cur };
      delete next[beatId];
      return next;
    });
  };

  if (beats.length === 0) {
    return (
      <View style={styles.root}>
        <View style={styles.toolbar}>
          <Pressable
            style={styles.tbBtn}
            onPress={onAddBeat}
            accessibilityLabel={t.addBeat}
          >
            <icons.PlusIcon size={14} color='#404040' />
            <Text style={styles.tbBtnText}>Add beat</Text>
          </Pressable>
        </View>
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyTitle}>{t.empty}</Text>
          <Text style={styles.emptyHint}>{t.emptyHint}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.toolbar}>
        <Text style={styles.hint} numberOfLines={2}>
          {t.hint}
        </Text>
        <View style={styles.tbRight}>
          <Pressable
            style={styles.tbBtn}
            onPress={onAddBeat}
            accessibilityLabel={t.addBeat}
          >
            <icons.PlusIcon size={14} color='#404040' />
            <Text style={styles.tbBtnText}>{t.addBeat}</Text>
          </Pressable>
          <Pressable
            style={[styles.tbBtn, !selectedLink ? styles.tbBtnDisabled : null]}
            disabled={!selectedLink}
            onPress={removeSelected}
            accessibilityLabel={t.deleteLink}
          >
            <icons.TrashIcon size={14} color='#404040' />
            <Text style={styles.tbBtnText}>{t.deleteLink}</Text>
          </Pressable>
        </View>
      </View>
      <ScrollView
        style={styles.scrollV}
        contentContainerStyle={{ height: BOARD_H }}
      >
        <ScrollView
          horizontal
          contentContainerStyle={{ width: BOARD_W, height: BOARD_H }}
        >
          <Pressable
            style={{ width: BOARD_W, height: BOARD_H }}
            onPress={() => {
              setSelectedLink(null);
              setLinkFrom(null);
              if (editingBeat) commitEditor();
            }}
          >
            <Svg
              width={BOARD_W}
              height={BOARD_H}
              style={StyleSheet.absoluteFill}
              pointerEvents='none'
            >
              {links.map(l => {
                const a = outPort(l.from);
                const b = inPort(l.to);
                const selected = selectedLink === l.id;
                return (
                  <Path
                    key={l.id}
                    d={linkPath(a, b)}
                    fill='none'
                    stroke={selected ? '#2563eb' : '#6b7280'}
                    strokeWidth={selected ? 2.5 : 1.5}
                    strokeDasharray={l.style === 'dashed' ? '5,4' : undefined}
                  />
                );
              })}
              {links.map(l => {
                if (l.style === 'line') return null;
                const b = inPort(l.to);
                const selected = selectedLink === l.id;
                // Arrow arrives from the left → points +x into the in-port. Fixed orientation (RN simplification).
                const pts = `${b.x - 8},${b.y - 4} ${b.x},${b.y} ${b.x - 8},${b.y + 4}`;
                return (
                  <Polygon
                    key={`a-${l.id}`}
                    points={pts}
                    fill={selected ? '#2563eb' : '#6b7280'}
                  />
                );
              })}
            </Svg>
            {/* Tap targets for the links (over the svg, which ignores touches). */}
            {links.map(l => {
              const a = outPort(l.from);
              const b = inPort(l.to);
              const midX = (a.x + b.x) / 2;
              const midY = (a.y + b.y) / 2;
              return (
                <Pressable
                  key={`hit-${l.id}`}
                  accessibilityLabel='Dependency arrow'
                  onPress={() => setSelectedLink(l.id)}
                  style={{
                    position: 'absolute',
                    left: midX - 16,
                    top: midY - 16,
                    width: 32,
                    height: 32,
                  }}
                />
              );
            })}
            {positioned.map(({ beat, x, y }) => (
              <BeatNode
                key={beat.id}
                id={beat.id}
                x={x}
                y={y}
                title={beat.title || t.untitled}
                body={beat.body}
                sceneCount={beat.sceneCount}
                editing={editingBeat === beat.id}
                isLinkSource={linkFrom === beat.id}
                isLinkTarget={!!linkFrom && linkFrom !== beat.id}
                draft={editingBeat === beat.id ? editDraft : null}
                onTap={() => onNodeTap(beat.id)}
                onPortTap={() => onPortTap(beat.id)}
                onLiveMove={pos =>
                  setLivePos(cur => ({ ...cur, [beat.id]: pos }))
                }
                onMoved={pos => onNodeMoved(beat.id, pos)}
                onDraft={setEditDraft}
                onSave={commitEditor}
                onCancel={cancelEditor}
                labels={t}
              />
            ))}
          </Pressable>
        </ScrollView>
      </ScrollView>
    </View>
  );
}

interface BeatNodeProps {
  id: string;
  x: number;
  y: number;
  title: string;
  body: string;
  sceneCount: number;
  editing: boolean;
  isLinkSource: boolean;
  isLinkTarget: boolean;
  draft: { title: string; body: string } | null;
  onTap(): void;
  onPortTap(): void;
  onLiveMove(pos: Pos): void;
  onMoved(pos: Pos): void;
  onDraft(d: { title: string; body: string }): void;
  onSave(): void;
  onCancel(): void;
  labels: BeatBoardLabels;
}

const BeatNode = memo(function BeatNode(p: BeatNodeProps) {
  const start = useRef<Pos>({ x: p.x, y: p.y });
  const moved = useRef(false);
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !p.editing,
        onMoveShouldSetPanResponder: (_e, g) =>
          !p.editing && (Math.abs(g.dx) > 3 || Math.abs(g.dy) > 3),
        onPanResponderGrant: () => {
          start.current = { x: p.x, y: p.y };
          moved.current = false;
        },
        onPanResponderMove: (_e, g) => {
          moved.current = true;
          p.onLiveMove({
            x: Math.max(0, start.current.x + g.dx),
            y: Math.max(0, start.current.y + g.dy),
          });
        },
        onPanResponderRelease: (_e, g) => {
          if (moved.current)
            p.onMoved({
              x: Math.max(0, start.current.x + g.dx),
              y: Math.max(0, start.current.y + g.dy),
            });
          else p.onTap();
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p.editing, p.x, p.y]
  );

  return (
    <View
      {...(p.editing ? {} : pan.panHandlers)}
      style={[
        styles.node,
        { left: p.x, top: p.y },
        p.editing
          ? styles.nodeEditing
          : p.isLinkSource
            ? styles.nodeLinkSrc
            : p.isLinkTarget
              ? styles.nodeTarget
              : null,
      ]}
    >
      {p.editing && p.draft ? (
        <View style={{ gap: 4 }}>
          <TextInput
            style={styles.nodeTitleInput}
            autoFocus
            value={p.draft.title}
            onChangeText={v => p.onDraft({ ...p.draft!, title: v })}
            onSubmitEditing={p.onSave}
            placeholder={p.labels.titlePlaceholder}
          />
          <TextInput
            style={styles.nodeBodyInput}
            multiline
            value={p.draft.body}
            onChangeText={v => p.onDraft({ ...p.draft!, body: v })}
            placeholder={p.labels.bodyPlaceholder}
          />
          <View style={styles.nodeActions}>
            <Pressable onPress={p.onCancel} style={styles.nodeActBtn}>
              <Text style={styles.nodeCancelText}>{p.labels.cancel}</Text>
            </Pressable>
            <Pressable
              onPress={p.onSave}
              style={[styles.nodeActBtn, styles.nodeSaveBtn]}
            >
              <Text style={styles.nodeSaveText}>{p.labels.save}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <>
          <Text style={styles.nodeTitle} numberOfLines={1}>
            {p.title}
          </Text>
          <Text style={styles.nodeBody} numberOfLines={3}>
            {p.body}
          </Text>
          <Text style={styles.nodeCount}>
            {p.sceneCount} scene{p.sceneCount === 1 ? '' : 's'}
          </Text>
          {/* LEFT port — leads IN. */}
          <View style={[styles.port, styles.portIn]} pointerEvents='none'>
            <icons.ChevronRightIcon size={10} color='#6b7280' />
          </View>
          {/* RIGHT port — tap to start a dependency from this beat. */}
          <Pressable
            accessibilityLabel='Start dependency from this beat'
            onPress={p.onPortTap}
            style={[
              styles.port,
              styles.portOut,
              p.isLinkSource ? styles.portOutActive : null,
            ]}
          >
            <icons.ChevronRightIcon size={10} color='#ffffff' />
          </Pressable>
        </>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fafafa' },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e5e7eb',
    backgroundColor: '#fafafa',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  hint: { flex: 1, fontSize: 11, color: '#6b7280' },
  tbRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tbBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#d4d4d4',
    backgroundColor: '#fff',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  tbBtnDisabled: { opacity: 0.4 },
  tbBtnText: { fontSize: 12, color: '#404040' },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 8,
  },
  emptyTitle: { fontSize: 14, color: '#6b7280' },
  emptyHint: {
    fontSize: 13,
    color: '#9ca3af',
    textAlign: 'center',
    maxWidth: 420,
  },
  scrollV: { flex: 1 },
  node: {
    position: 'absolute',
    width: NODE_W,
    minHeight: NODE_H,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#d4d4d4',
    backgroundColor: '#fff',
    padding: 8,
  },
  nodeEditing: { borderColor: '#3b82f6' },
  nodeTarget: { borderColor: '#262626' },
  nodeLinkSrc: { borderColor: '#2563eb' },
  nodeTitle: { fontSize: 12, fontWeight: '600', color: '#262626' },
  nodeBody: { marginTop: 4, fontSize: 11, color: '#6b7280' },
  nodeCount: { marginTop: 4, fontSize: 10, color: '#9ca3af' },
  nodeTitleInput: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 2,
    fontSize: 12,
    fontWeight: '600',
    color: '#262626',
  },
  nodeBodyInput: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 2,
    fontSize: 11,
    color: '#6b7280',
    minHeight: 44,
  },
  nodeActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 4 },
  nodeActBtn: { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 3 },
  nodeCancelText: { fontSize: 10, color: '#6b7280' },
  nodeSaveBtn: { backgroundColor: '#262626' },
  nodeSaveText: { fontSize: 10, color: '#fff' },
  port: {
    position: 'absolute',
    top: NODE_H / 2 - 7,
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  portIn: { left: -7, borderColor: '#a3a3a3', backgroundColor: '#fff' },
  portOut: { right: -7, borderColor: '#525252', backgroundColor: '#404040' },
  portOutActive: { backgroundColor: '#2563eb', borderColor: '#2563eb' },
});
