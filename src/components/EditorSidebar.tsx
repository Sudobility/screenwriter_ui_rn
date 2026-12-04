import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ENTITY_KINDS,
  type EntityKind,
  type EntityView,
} from '@sudobility/writing_core';
import {
  defaultSpellingPolicy,
  Navigator,
  type ScriptEditorHost,
} from '@sudobility/writing_ui_rn';
import {
  kindLabel,
  sceneCountOf,
  getStages,
  stageLabel,
} from '@sudobility/screenwriter_lib';
import {
  addSubplot,
  ensureStoryEntity,
  findStoryEntity,
  getSubplots,
  isStoryEntity,
} from '@sudobility/screenwriter_lib';
import { addNote, isNote, listNotes } from '@sudobility/screenwriter_lib';
import {
  clearLegacyStoryboards,
  storyboardList,
} from '@sudobility/screenwriter_lib';
import {
  beatsList,
  createBeat,
  deleteBeat,
  reorderBeat,
  scenesByBeat,
  seedBeatTemplate,
  setSceneBeat,
  updateBeat,
} from '@sudobility/screenwriter_lib';
import { BEAT_TEMPLATES } from '@sudobility/screenwriter_lib';
import { ChipSelect } from './ChipSelect';
import { useModelTick } from '../hooks/useModelTick';
import {
  BoltIcon,
  BookOpenIcon,
  CalendarDaysIcon,
  CameraIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CogIcon,
  CubeIcon,
  FilmIcon,
  FireIcon,
  HomeIcon,
  ListBulletIcon,
  MapPinIcon,
  MusicalNoteIcon,
  PaintBrushIcon,
  PencilSquareIcon,
  PlusIcon,
  RectangleGroupIcon,
  ShieldCheckIcon,
  SparklesIcon,
  SpeakerWaveIcon,
  Squares2X2Icon,
  SwatchIcon,
  TagIcon,
  TrashIcon,
  TruckIcon,
  UserPlusIcon,
  UsersIcon,
  WrenchIcon,
} from '../icons';

type IconCmp = (props: { size?: number; color?: string }) => ReactNode;
type SpecialSection =
  'beats' | 'scenes' | 'storyboards' | 'story' | 'notes' | 'more';
type Section = SpecialSection | EntityKind;

const ALWAYS_KINDS: readonly EntityKind[] = ['character', 'location'];

const KIND_ICONS: Partial<Record<EntityKind, IconCmp>> = {
  character: UsersIcon,
  location: MapPinIcon,
  prop: CubeIcon,
  wardrobe: SwatchIcon,
  makeupHair: SparklesIcon,
  vehicle: TruckIcon,
  animal: TagIcon,
  setDressing: HomeIcon,
  greenery: TagIcon,
  specialEffect: FireIcon,
  visualEffect: SparklesIcon,
  mechanicalEffect: CogIcon,
  stunt: BoltIcon,
  sound: SpeakerWaveIcon,
  music: MusicalNoteIcon,
  camera: CameraIcon,
  specialEquipment: WrenchIcon,
  backgroundActor: UserPlusIcon,
  security: ShieldCheckIcon,
  additionalLabor: WrenchIcon,
  animalHandler: TagIcon,
  artDepartment: PaintBrushIcon,
  unit: RectangleGroupIcon,
  scriptDay: CalendarDaysIcon,
  sequence: ListBulletIcon,
  misc: TagIcon,
};
const kindIcon = (k: EntityKind): IconCmp => KIND_ICONS[k] ?? CubeIcon;

export interface EditorSidebarProps {
  host: ScriptEditorHost;
  selectedEntityId: string | null;
  selectedStageId: string | null;
  onSelectEntity(entityId: string, stageId?: string | null): void;
  onJumpToScene(elementId: string): void;
  onShowScript(): void;
  onShowBeats(): void;
  onSelectStoryboard(sceneId: string): void;
  selectedStoryboardSceneId: string | null;
}

/**
 * Native port of `@sudobility/screenwriter_ui`'s `EditorSidebar`: a two-level editor navigation — a vertical
 * icon rail (Beats / Scenes / Storyboards / Story / Notes, then one icon per visible entity kind, then "+ More")
 * whose selection shows that section's list beside it, each list item a real master/detail selection owned by
 * the caller. Selection is still owned by the app (`onSelectEntity` / `onJumpToScene` / `onShowScript` /
 * `onShowBeats` / `onSelectStoryboard`); the rail follows an externally-driven selection.
 *
 * RN adaptations (flagged): the web beats drag-and-drop (drag a beat to reorder, drag a scene to physically move
 * it in the script and reassign its beat) is replaced by the already-present up/down reorder buttons for beats
 * and a `ChipSelect` ("Assign scene to beat") for scene→beat reassignment. Physically reordering a scene within
 * the script from the sidebar (web `moveSceneInScript` on drop) is NOT available here — scenes reassign beat
 * but keep their script order; reorder the script itself in the editor.
 */
export function EditorSidebar({
  host,
  selectedEntityId,
  selectedStageId,
  onSelectEntity,
  onJumpToScene,
  onShowScript,
  onShowBeats,
  onSelectStoryboard,
  selectedStoryboardSceneId,
}: EditorSidebarProps) {
  useModelTick(host);
  const [active, setActive] = useState<Section>('scenes');
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [addingKind, setAddingKind] = useState<EntityKind | null>(null);
  const [newName, setNewName] = useState('');
  const [pickingOtherKind, setPickingOtherKind] = useState(false);
  const [otherKind, setOtherKind] = useState<EntityKind | ''>('');
  const [otherName, setOtherName] = useState('');
  const [renamingBeat, setRenamingBeat] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    host.execute([{ id: 'entity.rebuild', params: {} }], {
      kind: 'local-command',
    });
    ensureStoryEntity(host);
    clearLegacyStoryboards(host);
  }, [host]);

  const all = host.model
    .entities()
    .filter(e => !isStoryEntity(e) && !isNote(e));
  const notes = listNotes(host);
  const storyboards = (() => {
    const byScene = new Map<
      string,
      { sceneId: string; heading: string; shots: number }
    >();
    for (const item of storyboardList(host)) {
      const cur = byScene.get(item.sceneId) ?? {
        sceneId: item.sceneId,
        heading: item.sceneHeading,
        shots: 0,
      };
      cur.shots += 1;
      byScene.set(item.sceneId, cur);
    }
    return [...byScene.values()];
  })();
  const sceneCount = host.model.scenes().length;
  const storyEntity = findStoryEntity(host);
  const subplots = storyEntity ? getSubplots(storyEntity) : [];
  const plotOpen =
    expanded.has('__plot__') ||
    (!!storyEntity &&
      selectedEntityId === storyEntity.id &&
      (selectedStageId === 'plot' ||
        !!selectedStageId?.startsWith('subplot:')));
  const openStoryItem = (key: string) => {
    ensureStoryEntity(host);
    const e = findStoryEntity(host);
    if (e) onSelectEntity(e.id, key);
  };
  const byKind = useMemo(() => {
    const m = new Map<EntityKind, EntityView[]>();
    for (const e of all) m.set(e.kind, [...(m.get(e.kind) ?? []), e]);
    return m;
  }, [all]);
  const visibleKinds = ENTITY_KINDS.filter(
    k => ALWAYS_KINDS.includes(k) || (byKind.get(k)?.length ?? 0) > 0
  );
  const otherKinds = ENTITY_KINDS.filter(k => !visibleKinds.includes(k));

  useEffect(() => {
    if (selectedStoryboardSceneId) {
      setActive('storyboards');
      return;
    }
    if (!selectedEntityId) return;
    const e = host.model.entity(selectedEntityId as never);
    if (!e) return;
    if (isStoryEntity(e)) setActive('story');
    else if (isNote(e)) setActive('notes');
    else setActive(e.kind);
  }, [selectedEntityId, selectedStoryboardSceneId, host]);

  const run = (id: string, params: Record<string, unknown>) => {
    const r = host.execute([{ id, params }], { kind: 'local-command' });
    if (!r.ok) {
      setError(`Could not ${id}.`);
      return { ok: false as const, detail: r.detail };
    }
    setError(null);
    const first = r.results[0];
    return { ok: true as const, effects: (first?.ok && first.effects) || [] };
  };

  const toggle = (key: string) =>
    setExpanded(cur => {
      const next = new Set(cur);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const ensureExpanded = (key: string) => {
    if (!expanded.has(key)) toggle(key);
  };

  const addEntity = (kind: EntityKind, name: string, onDone: () => void) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const res = run('entity.create', { kind, name: trimmed });
    if (res.ok) {
      onDone();
      const created = res.effects.find(e => e.kind === 'entityCreated');
      if (created) onSelectEntity(created.id, null);
    } else if (res.detail?.existingId) {
      setError(`An entity named "${trimmed}" already exists.`);
    }
  };

  const selectSection = (key: Section) => {
    setActive(key);
    setError(null);
    if (key !== 'more') {
      setPickingOtherKind(false);
      setOtherKind('');
      setOtherName('');
    }
    if (key === 'scenes') onShowScript();
    else if (key === 'beats') onShowBeats();
    else if (key === 'storyboards') {
      const first = storyboards[0];
      if (first) onSelectStoryboard(first.sceneId);
    } else if (key === 'notes') {
      if (notes[0]) onSelectEntity(notes[0].id, null);
    } else if (key !== 'more' && key !== 'story') {
      const first = byKind.get(key)?.[0];
      if (first) onSelectEntity(first.id, null);
    }
  };

  const railItems: {
    key: Section;
    label: string;
    Icon: IconCmp;
    count?: number;
  }[] = [
    { key: 'beats', label: 'Beats', Icon: RectangleGroupIcon },
    { key: 'scenes', label: 'Scenes', Icon: FilmIcon, count: sceneCount },
    { key: 'storyboards', label: 'Storyboards', Icon: Squares2X2Icon },
    { key: 'story', label: 'Story', Icon: BookOpenIcon },
    {
      key: 'notes',
      label: 'Notes',
      Icon: PencilSquareIcon,
      count: notes.length,
    },
    ...visibleKinds.map(k => ({
      key: k,
      label: kindLabel(k),
      Icon: kindIcon(k),
      count: byKind.get(k)?.length ?? 0,
    })),
  ];

  const sectionHeader = (label: string, right?: ReactNode) => (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{label}</Text>
      {right}
    </View>
  );

  const kindList = (k: EntityKind) => {
    const entities = byKind.get(k) ?? [];
    return (
      <View testID='catalog-kind-group'>
        {sectionHeader(
          kindLabel(k),
          <View style={styles.headerRight}>
            <Text style={styles.count}>{entities.length}</Text>
            {(k === 'character' || k === 'location') && (
              <Pressable
                accessibilityLabel='Re-scan the script for entities'
                onPress={() => run('entity.rebuild', {})}
              >
                <Text style={styles.headerAction}>Refresh</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityLabel={`Add ${kindLabel(k)}`}
              onPress={() => {
                setAddingKind(k);
                setNewName('');
              }}
            >
              <Text style={styles.plus}>+</Text>
            </Pressable>
          </View>
        )}
        {entities.map(en => {
          const stages = k === 'character' ? getStages(en) : [];
          if (stages.length === 0) {
            return (
              <ListRow
                key={en.id}
                indent={16}
                selected={selectedEntityId === en.id && !selectedStageId}
                onPress={() => onSelectEntity(en.id, null)}
                label={en.name}
                description={`${sceneCountOf(host, en.id)} ${sceneCountOf(host, en.id) === 1 ? 'scene' : 'scenes'}`}
              />
            );
          }
          const branchOpen = expanded.has(en.id) || selectedEntityId === en.id;
          return (
            <View key={en.id}>
              <Pressable
                style={[
                  styles.branchRow,
                  selectedEntityId === en.id && !selectedStageId
                    ? styles.rowSelected
                    : null,
                ]}
                onPress={() => onSelectEntity(en.id, null)}
              >
                <Pressable
                  hitSlop={6}
                  onPress={() => toggle(en.id)}
                  accessibilityLabel={branchOpen ? 'Collapse' : 'Expand'}
                >
                  <Text style={styles.caret}>{branchOpen ? '▾' : '▸'}</Text>
                </Pressable>
                <Text style={styles.branchLabel}>{en.name}</Text>
              </Pressable>
              {branchOpen &&
                stages.map(s => (
                  <ListRow
                    key={s.id}
                    indent={40}
                    selected={
                      selectedEntityId === en.id && selectedStageId === s.id
                    }
                    onPress={() => onSelectEntity(en.id, s.id)}
                    label={stageLabel(s)}
                  />
                ))}
            </View>
          );
        })}
        {addingKind === k && (
          <View style={styles.addRow}>
            <TextInput
              autoFocus
              spellCheck={defaultSpellingPolicy.entityName(k)}
              autoCorrect={defaultSpellingPolicy.entityName(k)}
              accessibilityLabel={`New ${kindLabel(k)} name`}
              placeholder='Name'
              style={styles.addInput}
              value={newName}
              onChangeText={setNewName}
              onSubmitEditing={() =>
                addEntity(k, newName, () => {
                  setNewName('');
                  setAddingKind(null);
                })
              }
            />
            <Btn
              text='Add'
              testID='entity-add'
              disabled={!newName.trim()}
              onPress={() =>
                addEntity(k, newName, () => {
                  setNewName('');
                  setAddingKind(null);
                })
              }
            />
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.root} testID='editor-sidebar'>
      <ScrollView
        style={styles.rail}
        contentContainerStyle={styles.railContent}
        accessibilityLabel='Sidebar sections'
      >
        {railItems.map(({ key, label, Icon, count }) => (
          <RailButton
            key={key}
            active={active === key}
            label={label}
            count={count}
            Icon={Icon}
            onPress={() => selectSection(key)}
          />
        ))}
        {otherKinds.length > 0 && (
          <RailButton
            active={active === 'more'}
            label='Add other kind'
            Icon={PlusIcon}
            onPress={() => selectSection('more')}
          />
        )}
      </ScrollView>

      <ScrollView style={styles.list} testID='sidebar-list'>
        {active === 'beats' &&
          (() => {
            const beats = beatsList(host);
            const { byBeat, unassigned } = scenesByBeat(host);
            const commitRename = () => {
              if (renamingBeat)
                updateBeat(host, renamingBeat.id, {
                  title: renamingBeat.name.trim(),
                });
              setRenamingBeat(null);
            };
            const beatOptions = [
              ...beats.map(o => ({
                value: o.id,
                label: o.title || 'Untitled beat',
              })),
              { value: '__none__', label: 'Unassigned' },
            ];
            const sceneRow = (
              s: {
                id: string;
                number?: string | null;
                index: number;
                headingText?: string;
              },
              current: string | null
            ) => (
              <View
                key={String(s.id)}
                style={styles.sceneRow}
                testID='beat-scene-row'
              >
                <Pressable
                  style={styles.sceneLabelBtn}
                  onPress={() => {
                    onJumpToScene(String(s.id));
                    setActive('scenes');
                  }}
                >
                  <Text numberOfLines={1} style={styles.sceneLabel}>
                    <Text style={styles.sceneNum}>
                      {s.number ?? (s.index >= 0 ? s.index + 1 : '')}{' '}
                    </Text>
                    {s.headingText || '(untitled scene)'}
                  </Text>
                </Pressable>
                <View style={styles.sceneAssign}>
                  <ChipSelect
                    options={beatOptions}
                    value={current ?? '__none__'}
                    onChange={v =>
                      setSceneBeat(
                        host,
                        String(s.id),
                        v === '__none__' ? null : v
                      )
                    }
                  />
                </View>
              </View>
            );
            return (
              <View testID='beats-section'>
                {sectionHeader(
                  'Beats',
                  <View style={styles.headerRight}>
                    <Text style={styles.count}>{beats.length}</Text>
                    <Pressable
                      accessibilityLabel='Add beat'
                      testID='beats-add-rail'
                      onPress={() => {
                        const before = new Set(beatsList(host).map(b => b.id));
                        createBeat(host, { title: 'New beat' });
                        const added = beatsList(host).find(
                          b => !before.has(b.id)
                        );
                        if (added) {
                          ensureExpanded(`beat:${added.id}`);
                          setRenamingBeat({ id: added.id, name: added.title });
                        }
                      }}
                    >
                      <Text style={styles.plus}>+</Text>
                    </Pressable>
                  </View>
                )}
                {beats.length === 0 && (
                  <View style={styles.emptyBlock}>
                    <Text style={styles.subtle}>No beats yet.</Text>
                    <ChipSelect
                      options={BEAT_TEMPLATES.map(t => ({
                        value: t.id,
                        label: t.name,
                      }))}
                      value=''
                      onChange={id => {
                        if (id) seedBeatTemplate(host, id);
                      }}
                    />
                    <Text style={styles.faint}>
                      Templates come pre-linked in order. Or add a beat with +,
                      then draw dependencies on the board.
                    </Text>
                  </View>
                )}
                {beats.map((beat, i) => {
                  const open = expanded.has(`beat:${beat.id}`);
                  const renaming = renamingBeat?.id === beat.id;
                  const beatScenes = byBeat.get(beat.id) ?? [];
                  return (
                    <View key={beat.id} testID='beat-group'>
                      <View style={styles.beatRow}>
                        <Pressable
                          hitSlop={6}
                          accessibilityLabel={
                            open ? 'Collapse beat' : 'Expand beat'
                          }
                          onPress={() => toggle(`beat:${beat.id}`)}
                        >
                          <Text style={styles.caret}>{open ? '▾' : '▸'}</Text>
                        </Pressable>
                        {renaming ? (
                          <TextInput
                            autoFocus
                            accessibilityLabel='Beat name'
                            testID='beat-name-input'
                            style={styles.beatNameInput}
                            value={renamingBeat!.name}
                            onChangeText={v =>
                              setRenamingBeat({ id: beat.id, name: v })
                            }
                            onBlur={commitRename}
                            onSubmitEditing={commitRename}
                          />
                        ) : (
                          <Pressable
                            style={styles.beatNameBtn}
                            testID='beat-name'
                            onPress={() =>
                              setRenamingBeat({ id: beat.id, name: beat.title })
                            }
                          >
                            <Text numberOfLines={1} style={styles.beatName}>
                              <Text style={styles.sceneNum}>{i + 1} </Text>
                              {beat.title || 'Untitled beat'}
                            </Text>
                          </Pressable>
                        )}
                        <Text style={styles.beatCount}>
                          {beatScenes.length}
                        </Text>
                        <IconBtn
                          label='Move up'
                          disabled={i === 0}
                          onPress={() =>
                            reorderBeat(host, beat.id, {
                              before: beats[i - 1]!.id,
                            })
                          }
                          Icon={ChevronUpIcon}
                        />
                        <IconBtn
                          label='Move down'
                          disabled={i === beats.length - 1}
                          onPress={() =>
                            reorderBeat(host, beat.id, {
                              after: beats[i + 1]!.id,
                            })
                          }
                          Icon={ChevronDownIcon}
                        />
                        <IconBtn
                          label='Remove beat'
                          testID='beat-remove'
                          onPress={() => {
                            deleteBeat(host, beat.id);
                            if (renamingBeat?.id === beat.id)
                              setRenamingBeat(null);
                          }}
                          Icon={TrashIcon}
                          danger
                        />
                      </View>
                      {open &&
                        (beatScenes.length === 0 ? (
                          <Text style={styles.noScenes}>No scenes</Text>
                        ) : (
                          beatScenes.map(s => sceneRow(s as never, beat.id))
                        ))}
                    </View>
                  );
                })}
                {unassigned.length > 0 &&
                  (() => {
                    const open = expanded.has('beat:__unassigned__');
                    return (
                      <View testID='beat-unassigned'>
                        <Pressable
                          style={styles.beatRow}
                          onPress={() => toggle('beat:__unassigned__')}
                        >
                          <Text style={styles.caret}>{open ? '▾' : '▸'}</Text>
                          <Text style={[styles.branchLabel, styles.unassigned]}>
                            Unassigned
                          </Text>
                          <Text style={styles.count}>{unassigned.length}</Text>
                        </Pressable>
                        {open &&
                          unassigned.map(s => sceneRow(s as never, null))}
                      </View>
                    );
                  })()}
              </View>
            );
          })()}

        {active === 'scenes' && (
          <View testID='scenes-section'>
            {sectionHeader(
              'Scenes',
              <Text style={styles.count}>
                {sceneCount} {sceneCount === 1 ? 'scene' : 'scenes'}
              </Text>
            )}
            <Navigator host={host} onJumpTo={onJumpToScene} />
          </View>
        )}

        {active === 'storyboards' && (
          <View testID='storyboards-navigation'>
            {sectionHeader('Storyboards')}
            {storyboards.length === 0 ? (
              <Text style={styles.emptyText}>
                No storyboards yet. Generate one from a scene with the AI
                “Generate storyboard” action or the script toolbar.
              </Text>
            ) : (
              storyboards.map(({ sceneId, heading, shots }) => (
                <ListRow
                  key={sceneId}
                  indent={16}
                  label={heading || '(untitled scene)'}
                  description={`${shots} shot${shots === 1 ? '' : 's'} boarded`}
                  selected={selectedStoryboardSceneId === sceneId}
                  onPress={() => onSelectStoryboard(sceneId)}
                />
              ))
            )}
          </View>
        )}

        {active === 'story' && (
          <View testID='catalog-story-group'>
            {sectionHeader('Story')}
            <ListRow
              indent={16}
              label='Theme'
              selected={
                !!storyEntity &&
                selectedEntityId === storyEntity.id &&
                selectedStageId === 'theme'
              }
              onPress={() => openStoryItem('theme')}
            />
            <ListRow
              indent={16}
              label='Tagline'
              selected={
                !!storyEntity &&
                selectedEntityId === storyEntity.id &&
                selectedStageId === 'tagline'
              }
              onPress={() => openStoryItem('tagline')}
            />
            <ListRow
              indent={16}
              label='Synopsis'
              selected={
                !!storyEntity &&
                selectedEntityId === storyEntity.id &&
                selectedStageId === 'synopsis'
              }
              onPress={() => openStoryItem('synopsis')}
            />
            <View>
              <Pressable
                style={[
                  styles.branchRow,
                  storyEntity &&
                  selectedEntityId === storyEntity.id &&
                  selectedStageId === 'plot'
                    ? styles.rowSelected
                    : null,
                ]}
                onPress={() => openStoryItem('plot')}
              >
                <Pressable
                  hitSlop={6}
                  onPress={() => toggle('__plot__')}
                  accessibilityLabel={plotOpen ? 'Collapse' : 'Expand'}
                >
                  <Text style={styles.caret}>{plotOpen ? '▾' : '▸'}</Text>
                </Pressable>
                <Text style={styles.branchLabel}>Plot</Text>
                <Pressable
                  accessibilityLabel='Add subplot'
                  onPress={() => {
                    ensureExpanded('__plot__');
                    const e2 = findStoryEntity(host);
                    if (e2)
                      onSelectEntity(e2.id, `subplot:${addSubplot(host, e2)}`);
                  }}
                >
                  <Text style={styles.plus}>+</Text>
                </Pressable>
              </Pressable>
              {plotOpen &&
                subplots.map(s => (
                  <ListRow
                    key={s.id}
                    indent={40}
                    label={s.name || 'Untitled subplot'}
                    selected={
                      !!storyEntity &&
                      selectedEntityId === storyEntity.id &&
                      selectedStageId === `subplot:${s.id}`
                    }
                    onPress={() => openStoryItem(`subplot:${s.id}`)}
                  />
                ))}
            </View>
          </View>
        )}

        {active === 'notes' && (
          <View testID='catalog-notes-group'>
            {sectionHeader(
              'Notes',
              <View style={styles.headerRight}>
                <Text style={styles.count}>{notes.length}</Text>
                <Pressable
                  accessibilityLabel='Add a note'
                  testID='note-add'
                  onPress={() => {
                    const id = addNote(host);
                    if (id) onSelectEntity(id, null);
                    else setError('Could not add a note.');
                  }}
                >
                  <Text style={styles.plus}>+</Text>
                </Pressable>
              </View>
            )}
            {notes.map(n => (
              <ListRow
                key={n.id}
                indent={16}
                label={n.name}
                description={
                  n.description.plain.trim().split('\n')[0]?.slice(0, 60) ||
                  'Empty'
                }
                selected={selectedEntityId === n.id}
                onPress={() => onSelectEntity(n.id, null)}
              />
            ))}
          </View>
        )}

        {active !== 'beats' &&
          active !== 'scenes' &&
          active !== 'storyboards' &&
          active !== 'story' &&
          active !== 'notes' &&
          active !== 'more' &&
          kindList(active)}

        {active === 'more' && (
          <View testID='catalog-other-group'>
            {sectionHeader('Add other kind')}
            {pickingOtherKind ? (
              <View style={styles.otherPicker}>
                <ChipSelect
                  options={otherKinds.map(k => ({
                    value: k,
                    label: kindLabel(k),
                  }))}
                  value={otherKind}
                  onChange={v => setOtherKind(v as EntityKind)}
                />
                <TextInput
                  spellCheck={
                    otherKind
                      ? defaultSpellingPolicy.entityName(otherKind)
                      : false
                  }
                  autoCorrect={
                    otherKind
                      ? defaultSpellingPolicy.entityName(otherKind)
                      : false
                  }
                  accessibilityLabel='New entity name'
                  placeholder='Name'
                  style={styles.addInput}
                  value={otherName}
                  onChangeText={setOtherName}
                />
                <Btn
                  text='Add'
                  disabled={!otherKind || !otherName.trim()}
                  onPress={() => {
                    if (otherKind)
                      addEntity(otherKind, otherName, () => {
                        setOtherName('');
                        setPickingOtherKind(false);
                        setOtherKind('');
                      });
                  }}
                />
              </View>
            ) : (
              <Pressable
                onPress={() => setPickingOtherKind(true)}
                style={styles.addOther}
              >
                <Text style={styles.subtle}>+ Add other kind</Text>
              </Pressable>
            )}
          </View>
        )}

        {error ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>
    </View>
  );
}

function RailButton({
  active,
  label,
  count,
  Icon,
  onPress,
}: {
  active: boolean;
  label: string;
  count?: number;
  Icon: IconCmp;
  onPress(): void;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      testID='rail'
      onPress={onPress}
      style={[styles.railBtn, active ? styles.railBtnOn : null]}
    >
      <Icon size={20} color={active ? '#ffffff' : '#6b7280'} />
      {count ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function ListRow({
  indent,
  label,
  description,
  selected,
  onPress,
}: {
  indent: number;
  label: string;
  description?: string;
  selected?: boolean;
  onPress(): void;
}) {
  return (
    <Pressable
      style={[
        styles.listRow,
        { paddingLeft: indent },
        selected ? styles.rowSelected : null,
      ]}
      onPress={onPress}
    >
      <Text
        numberOfLines={1}
        style={[styles.listLabel, selected ? styles.listLabelSelected : null]}
      >
        {label}
      </Text>
      {description ? (
        <Text numberOfLines={1} style={styles.listDesc}>
          {description}
        </Text>
      ) : null}
    </Pressable>
  );
}

function Btn({
  text,
  onPress,
  disabled,
  testID,
}: {
  text: string;
  onPress(): void;
  disabled?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      disabled={disabled}
      testID={testID}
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

function IconBtn({
  label,
  onPress,
  disabled,
  Icon,
  danger,
  testID,
}: {
  label: string;
  onPress(): void;
  disabled?: boolean;
  Icon: IconCmp;
  danger?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      testID={testID}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={disabled ? styles.iconBtnDisabled : null}
    >
      <Icon size={15} color={danger ? '#9ca3af' : '#9ca3af'} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row' },
  rail: {
    flexGrow: 0,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: '#e5e7eb',
    backgroundColor: '#fafafa',
  },
  railContent: {
    alignItems: 'center',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  railBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
  },
  railBtnOn: { backgroundColor: '#262626' },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 3,
    borderRadius: 8,
    backgroundColor: '#e5e5e5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 10, color: '#525252' },
  list: { flex: 1 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#f3f4f6',
  },
  sectionTitle: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    color: '#6b7280',
  },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  count: { fontSize: 11, color: '#9ca3af' },
  headerAction: { fontSize: 11, color: '#9ca3af' },
  plus: {
    fontSize: 18,
    lineHeight: 20,
    color: '#9ca3af',
    paddingHorizontal: 4,
  },
  listRow: { paddingRight: 12, paddingVertical: 6 },
  rowSelected: { backgroundColor: '#f3f4f6' },
  listLabel: { fontSize: 14, color: '#111827' },
  listLabelSelected: { fontWeight: '600' },
  listDesc: { fontSize: 12, color: '#9ca3af' },
  branchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 16,
    paddingRight: 12,
    paddingVertical: 6,
  },
  branchLabel: { flex: 1, fontSize: 14, color: '#111827' },
  caret: { width: 14, color: '#9ca3af', fontSize: 12 },
  unassigned: { fontStyle: 'italic', color: '#6b7280' },
  addRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: 'center',
  },
  addInput: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 14,
    color: '#111827',
    backgroundColor: '#fff',
  },
  beatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 6,
  },
  beatNameInput: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    fontSize: 14,
    color: '#111827',
    backgroundColor: '#fff',
  },
  beatNameBtn: { flex: 1, minWidth: 0 },
  beatName: { fontSize: 14, color: '#111827' },
  beatCount: { fontSize: 11, color: '#9ca3af', width: 20, textAlign: 'right' },
  sceneNum: { color: '#9ca3af' },
  sceneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 40,
    paddingRight: 12,
    paddingVertical: 4,
  },
  sceneLabelBtn: { flex: 1, minWidth: 0 },
  sceneLabel: { fontSize: 13, color: '#111827' },
  sceneAssign: { maxWidth: 160 },
  noScenes: {
    paddingLeft: 40,
    paddingRight: 12,
    paddingVertical: 4,
    fontSize: 12,
    color: '#9ca3af',
  },
  iconBtnDisabled: { opacity: 0.3 },
  emptyBlock: { paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  emptyText: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    fontSize: 12,
    color: '#6b7280',
  },
  subtle: { fontSize: 12, color: '#6b7280' },
  faint: { fontSize: 11, color: '#9ca3af' },
  otherPicker: { paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  addOther: { paddingHorizontal: 12, paddingVertical: 8 },
  btn: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    backgroundColor: '#fff',
  },
  btnText: { fontSize: 12, color: '#262626' },
  btnPressed: { backgroundColor: '#f5f5f5' },
  btnDisabled: { opacity: 0.4 },
  error: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    fontSize: 12,
    color: '#dc2626',
  },
});
