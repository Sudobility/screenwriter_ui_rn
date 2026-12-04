import { useState, type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { EntityKind } from '@sudobility/writing_core';
import {
  defaultSpellingPolicy,
  type ScriptEditorHost,
} from '@sudobility/writing_ui_rn';
import { kindLabel, sceneCountOf } from '@sudobility/screenwriter_lib';
import {
  addAge,
  deleteStage,
  describeCharacterForImage,
  getOwnSkeleton,
  getStages,
  setOwnSkeleton,
  setOwnSkeletonField,
  setStageField,
  setStageSkeleton,
  stageLabel,
} from '@sudobility/screenwriter_lib';
import { isNote } from '@sudobility/screenwriter_lib';
import {
  addSubplot,
  deleteSubplot,
  getPlotMain,
  getSubplots,
  getSynopsis,
  getTagline,
  getTheme,
  isStoryEntity,
  readVoiceProfile,
  setPlotMain,
  setSubplotField,
  setSynopsis,
  setTagline,
  setTheme,
  voiceProfilePatch,
} from '@sudobility/screenwriter_lib';
import type {
  CharacterVisualState,
  LocationVisualState,
  PropVisualState,
} from '@sudobility/screenwriter_types';
import { useModelTick } from '../hooks/useModelTick';
import { CharacterSkeletonEditor } from './CharacterSkeletonEditor';
import { GenerateSkeletonBox } from './GenerateSkeletonBox';
import { PolishDialogueSection } from './PolishDialogueSection';
import { CharacterSheetSection } from './CharacterSheetSection';
import { LocationSheetSection } from './LocationSheetSection';
import { PropSheetSection } from './PropSheetSection';
import {
  ProductionImagesSection,
  type ProductionImage,
  type ProductionKind,
} from './ProductionImagesSection';
import { VoiceProfileBox } from './VoiceProfileBox';
import { CharacterInterviewBox } from './CharacterInterviewBox';

/**
 * The injected image/byte seams the entity's visual-sheet + production-image sections need (RN cannot fetch
 * image bytes or run a file picker itself — the app shell provides these). Forwarded unchanged to
 * `CharacterSheetSection` / `LocationSheetSection` / `PropSheetSection` / `ProductionImagesSection`.
 */
export interface EntityImageSeams {
  loadLooks(looksImageId: string): Promise<string[]>;
  loadSheet(sheetImageId: string): Promise<string>;
  uploadSheet(dataUrl: string): Promise<string>;
  loadTimeImage(time: string, imageId: string): Promise<string>;
  uploadTime(time: string, dataUrl: string): Promise<string>;
  loadImage(imageId: string): Promise<string>;
  pickImage(): Promise<string | null>;
}

const SOURCE_LABEL: Record<'speaker' | 'heading' | 'tag', string> = {
  speaker: 'Speaks',
  heading: 'Scene heading',
  tag: 'Tagged',
};

export interface EntityDetailViewProps {
  host: ScriptEditorHost;
  entityId: string;
  stageId: string | null;
  onJumpTo(elementId: string): void;
  onSelectStage(stageId: string | null): void;
  onDeleted(): void;
  scriptTitle?: string;
  documentId: string;
  projectId: string;
  /** Image/byte seams forwarded to the visual-sheet + production sections. */
  imageSeams: EntityImageSeams;
  /** ProductionImagesSection "choose a project style" (web react-router link → app navigation). */
  onChooseStyle?(): void;
  /**
   * Print a printable item (note / description / synopsis / plot / skeleton). The web derives a printable doc
   * (`printableFor`) and prints it (`printDoc`, window.print); in RN that is a platform seam — when provided, a
   * Print button is shown and calls this. (The web `hasParagraphs` gate is deferred to the app's decision.)
   */
  onPrintItem?(
    entityId: string,
    stageId: string | null,
    scriptTitle?: string
  ): void;
}

/** Controlled field that mirrors the web's `defaultValue` + commit-on-blur (parent keys it to reset on entity change). */
function CommitField({
  seed,
  onCommit,
  multiline,
  numberOfLines,
  placeholder,
  accessibilityLabel,
  spellCheck = true,
  testID,
}: {
  seed: string;
  onCommit(value: string): void;
  multiline?: boolean;
  numberOfLines?: number;
  placeholder?: string;
  accessibilityLabel?: string;
  spellCheck?: boolean;
  testID?: string;
}) {
  const [v, setV] = useState(seed);
  return (
    <TextInput
      style={[
        styles.input,
        multiline ? { minHeight: 22 * (numberOfLines ?? 3) } : null,
      ]}
      value={v}
      onChangeText={setV}
      onBlur={() => onCommit(v)}
      multiline={multiline}
      spellCheck={spellCheck}
      autoCorrect={spellCheck}
      placeholder={placeholder}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    />
  );
}

function DetailFrame({
  children,
  footer,
  actions,
}: {
  children: ReactNode;
  footer?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <View style={styles.frame}>
      <ScrollView
        style={styles.frameBody}
        contentContainerStyle={styles.frameBodyContent}
      >
        {actions ? <View style={styles.actionsRow}>{actions}</View> : null}
        {children}
      </ScrollView>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  );
}

function Btn({
  text,
  onPress,
  disabled,
  testID,
  kind,
}: {
  text: string;
  onPress(): void;
  disabled?: boolean;
  testID?: string;
  kind?: 'default' | 'link' | 'danger';
}) {
  if (kind === 'link') {
    return (
      <Pressable onPress={onPress} testID={testID}>
        <Text style={styles.link}>{text}</Text>
      </Pressable>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      testID={testID}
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

export function EntityDetailView({
  host,
  entityId,
  stageId,
  onJumpTo,
  onSelectStage,
  onDeleted,
  scriptTitle,
  documentId,
  projectId,
  imageSeams,
  onChooseStyle,
  onPrintItem,
}: EntityDetailViewProps) {
  useModelTick(host);
  const [error, setError] = useState<string | null>(null);
  const [deleteBlocked, setDeleteBlocked] = useState(false);
  const [stageDeletePending, setStageDeletePending] = useState(false);
  const [alias, setAlias] = useState('');
  const [skeletonVersion, setSkeletonVersion] = useState(0);

  const run = (id: string, params: Record<string, unknown>) => {
    const r = host.execute([{ id, params }], { kind: 'local-command' });
    if (!r.ok) {
      setError(`Could not ${id}.`);
      return { ok: false as const, detail: r.detail };
    }
    setError(null);
    return { ok: true as const };
  };

  const entity = host.model.entity(entityId as never);
  if (!entity) {
    onDeleted();
    return null;
  }

  const printButton = onPrintItem ? (
    <Btn
      text='Print'
      onPress={() => onPrintItem(entity.id, stageId, scriptTitle)}
      testID='print-item'
    />
  ) : undefined;

  if (isStoryEntity(entity)) {
    const subplots = getSubplots(entity);
    const subplotId = stageId?.startsWith('subplot:')
      ? stageId.slice('subplot:'.length)
      : null;
    const activeSubplot = subplotId
      ? subplots.find(s => s.id === subplotId)
      : undefined;
    if (subplotId && !activeSubplot) {
      onSelectStage(null);
      return null;
    }
    const key = activeSubplot ? 'subplot' : (stageId ?? 'theme');
    return (
      <DetailFrame
        actions={printButton}
        footer={
          key === 'plot' || key === 'subplot' ? (
            <Btn
              text='+ Add subplot'
              testID='add-subplot'
              onPress={() =>
                onSelectStage(`subplot:${addSubplot(host, entity)}`)
              }
            />
          ) : undefined
        }
      >
        <Text style={styles.sectionHeading}>Story</Text>
        {key === 'theme' && (
          <Labeled label='Theme'>
            <CommitField
              key={entity.id}
              seed={getTheme(entity)}
              testID='story-field-theme'
              onCommit={v => setTheme(host, entity, v)}
            />
          </Labeled>
        )}
        {key === 'tagline' && (
          <Labeled label='Tagline'>
            <CommitField
              key={entity.id}
              seed={getTagline(entity)}
              testID='story-field-tagline'
              onCommit={v => setTagline(host, entity, v)}
            />
          </Labeled>
        )}
        {key === 'synopsis' && (
          <Labeled label='Synopsis'>
            <CommitField
              key={entity.id}
              seed={getSynopsis(entity)}
              multiline
              numberOfLines={10}
              testID='story-field-synopsis'
              onCommit={v => setSynopsis(host, entity, v)}
            />
          </Labeled>
        )}
        {key === 'plot' && (
          <Labeled label='Main plot'>
            <CommitField
              key={entity.id}
              seed={getPlotMain(entity)}
              multiline
              numberOfLines={8}
              testID='story-field-plot-main'
              onCommit={v => setPlotMain(host, entity, v)}
            />
          </Labeled>
        )}
        {activeSubplot && (
          <>
            <Labeled label='Name'>
              <CommitField
                key={activeSubplot.id}
                seed={activeSubplot.name}
                testID='story-field-subplot-name'
                onCommit={v =>
                  setSubplotField(host, entity, activeSubplot.id, {
                    name: v.trim() || 'Untitled subplot',
                  })
                }
              />
            </Labeled>
            <Labeled label='Text'>
              <CommitField
                key={`${activeSubplot.id}-text`}
                seed={activeSubplot.text}
                multiline
                numberOfLines={8}
                testID='story-field-subplot-text'
                onCommit={v =>
                  setSubplotField(host, entity, activeSubplot.id, { text: v })
                }
              />
            </Labeled>
            <DangerZone
              pending={stageDeletePending}
              setPending={setStageDeletePending}
              promptText='Delete this subplot? This cannot be undone.'
              deleteText='Delete subplot'
              triggerText='Delete this subplot'
              onDelete={() => {
                deleteSubplot(host, entity, activeSubplot.id);
                setStageDeletePending(false);
                onSelectStage('plot');
              }}
            />
          </>
        )}
      </DetailFrame>
    );
  }

  const isCharacter = entity.kind === 'character';
  const isLocation = entity.kind === 'location';
  const isProp = entity.kind === 'prop';
  const productionKind = (
    ['wardrobe', 'makeupHair', 'vehicle', 'setDressing'] as const
  ).find(kind => kind === entity.kind) as ProductionKind | undefined;
  const stages = isCharacter ? getStages(entity) : [];
  const stage = stageId ? stages.find(s => s.id === stageId) : undefined;
  if (stageId && !stage) {
    onSelectStage(null);
    return null;
  }

  const occurrences = host.model.occurrences(entity.id);

  const aliasesEditor = (
    <View>
      <Text style={styles.subHeading}>Aliases</Text>
      <View style={{ gap: 4 }}>
        {entity.aliases.map(a => (
          <View key={a} style={styles.aliasRow}>
            <Text style={styles.aliasText}>{a}</Text>
            <Btn
              text='Remove'
              onPress={() =>
                run('entity.removeAlias', { entityId: entity.id, alias: a })
              }
            />
          </View>
        ))}
      </View>
      <View style={styles.aliasAdd}>
        <TextInput
          style={[styles.input, { flex: 1 }]}
          accessibilityLabel='New alias'
          autoCorrect={false}
          value={alias}
          onChangeText={setAlias}
        />
        <Btn
          text='Add'
          disabled={!alias.trim()}
          onPress={() => {
            if (alias.trim()) {
              run('entity.addAlias', {
                entityId: entity.id,
                alias: alias.trim(),
              });
              setAlias('');
            }
          }}
        />
      </View>
    </View>
  );

  const deleteEntity = (force: boolean) => {
    const res = run('entity.delete', {
      entityId: entity.id,
      ...(force ? { force: true } : {}),
    });
    if (res.ok) onDeleted();
    else if (!force && (res.detail?.tagIds || res.detail?.locationElementIds))
      setDeleteBlocked(true);
  };

  if (stage) {
    return (
      <DetailFrame
        actions={printButton}
        footer={
          <Btn
            text='+ Add Age'
            testID='add-age'
            onPress={() => onSelectStage(addAge(host, entity))}
          />
        }
      >
        <View>
          <Btn
            kind='link'
            text={`← ${entity.name}`}
            onPress={() => onSelectStage(null)}
          />
          <Text style={styles.subtle} testID='stage-heading'>
            {entity.name} · Age {stageLabel(stage)}
          </Text>
        </View>
        <GenerateSkeletonBox
          existing={stage.skeleton}
          onApply={merged => {
            setStageSkeleton(host, entity, stage.id, merged);
            setSkeletonVersion(v => v + 1);
          }}
        />
        <CharacterSkeletonEditor
          key={`${stage.id}-${skeletonVersion}`}
          skeleton={stage.skeleton}
          onFieldCommit={(key, value) =>
            setStageField(host, entity, stage.id, key, value)
          }
        />
        <DangerZone
          pending={stageDeletePending}
          setPending={setStageDeletePending}
          promptText='Delete this life stage? This cannot be undone.'
          deleteText='Delete stage'
          triggerText='Delete this stage'
          onDelete={() => {
            deleteStage(host, entity, stage.id);
            setStageDeletePending(false);
            onSelectStage(null);
          }}
        />
      </DetailFrame>
    );
  }

  if (isNote(entity)) {
    return (
      <DetailFrame actions={printButton}>
        <Labeled label='Title'>
          <CommitField
            key={entity.id}
            seed={entity.name}
            testID='note-title'
            onCommit={v =>
              v.trim() &&
              v.trim() !== entity.name &&
              run('entity.update', {
                entityId: entity.id,
                patch: { name: v.trim() },
              })
            }
          />
        </Labeled>
        <Text style={styles.subtle}>Note</Text>
        <Labeled label='Text'>
          <CommitField
            key={`${entity.id}-note`}
            seed={entity.description.plain}
            multiline
            numberOfLines={18}
            testID='note-body'
            onCommit={v =>
              v !== entity.description.plain &&
              run('entity.update', {
                entityId: entity.id,
                patch: { description: v },
              })
            }
          />
        </Labeled>
        <DangerZone
          pending={stageDeletePending}
          setPending={setStageDeletePending}
          promptText='Delete this note? This cannot be undone.'
          deleteText='Delete note'
          triggerText='Delete this note'
          triggerTestID='note-delete'
          deleteTestID='note-delete-confirm'
          onDelete={() => {
            setStageDeletePending(false);
            if (run('entity.delete', { entityId: entity.id, force: true }).ok)
              onDeleted();
          }}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </DetailFrame>
    );
  }

  return (
    <DetailFrame
      actions={printButton}
      footer={
        isCharacter ? (
          <Btn
            text='+ Add Age'
            testID='add-age'
            onPress={() => onSelectStage(addAge(host, entity))}
          />
        ) : undefined
      }
    >
      <View>
        <Labeled label='Name'>
          <CommitField
            key={entity.id}
            seed={entity.name}
            spellCheck={defaultSpellingPolicy.entityName(
              entity.kind as EntityKind
            )}
            testID='entity-name'
            onCommit={v =>
              v.trim() &&
              v.trim() !== entity.name &&
              run('entity.update', {
                entityId: entity.id,
                patch: { name: v.trim() },
              })
            }
          />
        </Labeled>
        <Text style={styles.subtle}>
          {kindLabel(entity.kind as EntityKind)} ·{' '}
          {sceneCountOf(host, entity.id)}{' '}
          {sceneCountOf(host, entity.id) === 1 ? 'scene' : 'scenes'}
        </Text>
      </View>

      {isCharacter ? (
        stages.length > 0 ? (
          <>
            {aliasesEditor}
            <View>
              <Text style={styles.subHeading}>Life stages</Text>
              <View style={{ gap: 4 }}>
                {stages.map(s => (
                  <Btn
                    key={s.id}
                    kind='link'
                    text={stageLabel(s)}
                    onPress={() => onSelectStage(s.id)}
                  />
                ))}
              </View>
            </View>
          </>
        ) : (
          <View>
            <Text style={styles.subHeading}>Skeleton</Text>
            <GenerateSkeletonBox
              existing={getOwnSkeleton(entity)}
              onApply={merged => {
                setOwnSkeleton(host, entity, merged);
                setSkeletonVersion(v => v + 1);
              }}
            />
            <CharacterSkeletonEditor
              key={`${entity.id}-${skeletonVersion}`}
              skeleton={getOwnSkeleton(entity)}
              onFieldCommit={(key, value) =>
                setOwnSkeletonField(host, entity, key, value)
              }
              socialExtra={aliasesEditor}
            />
          </View>
        )
      ) : (
        <>
          {isLocation && (
            <View>
              <Text style={styles.subHeading}>Setting</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {(['int', 'ext'] as const).map(v => {
                  const selected =
                    (entity.fields as Record<string, unknown>).setting === v;
                  return (
                    <Pressable
                      key={v}
                      testID={`location-setting-${v}`}
                      accessibilityState={{ selected }}
                      onPress={() =>
                        run('entity.update', {
                          entityId: entity.id,
                          patch: { fields: { setting: selected ? null : v } },
                        })
                      }
                      style={[styles.chip, selected ? styles.chipOn : null]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          selected ? styles.chipOnText : null,
                        ]}
                      >
                        {v === 'int' ? 'Interior (INT)' : 'Exterior (EXT)'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
          <Labeled label='Description'>
            <CommitField
              key={`${entity.id}-desc`}
              seed={entity.description.plain}
              multiline
              numberOfLines={3}
              testID='entity-description'
              onCommit={v =>
                v !== entity.description.plain &&
                run('entity.update', {
                  entityId: entity.id,
                  patch: { description: v },
                })
              }
            />
          </Labeled>
        </>
      )}

      {isCharacter && (
        <VoiceProfileBox
          key={`${entity.id}-voice`}
          host={host}
          name={entity.name}
          aliases={entity.aliases}
          value={readVoiceProfile(entity.attributes)}
          onChange={value =>
            run('entity.update', {
              entityId: entity.id,
              patch: voiceProfilePatch(value),
            })
          }
        />
      )}
      {isCharacter && (
        <CharacterInterviewBox
          key={`${entity.id}-interview`}
          host={host}
          name={entity.name}
          aliases={entity.aliases}
          profile={readVoiceProfile(entity.attributes)}
        />
      )}
      {isCharacter && (
        <CharacterSheetSection
          key={entity.id}
          documentId={documentId}
          characterId={entity.id}
          characterInfo={describeCharacterForImage(entity)}
          value={
            (entity.fields.characterSheet as
              CharacterVisualState | undefined) ?? null
          }
          onChange={value =>
            run('entity.update', {
              entityId: entity.id,
              patch: { fields: { characterSheet: value } },
            })
          }
          loadLooks={imageSeams.loadLooks}
          loadSheet={imageSeams.loadSheet}
          uploadSheet={imageSeams.uploadSheet}
          pickImage={imageSeams.pickImage}
        />
      )}
      {isLocation && (
        <LocationSheetSection
          key={entity.id}
          documentId={documentId}
          locationId={entity.id}
          locationName={entity.name}
          value={
            (entity.fields.locationSheet as LocationVisualState | undefined) ??
            null
          }
          onChange={value =>
            run('entity.update', {
              entityId: entity.id,
              patch: { fields: { locationSheet: value } },
            })
          }
          loadLooks={imageSeams.loadLooks}
          loadTimeImage={imageSeams.loadTimeImage}
          uploadTime={imageSeams.uploadTime}
          pickImage={imageSeams.pickImage}
        />
      )}
      {isProp && (
        <PropSheetSection
          key={entity.id}
          documentId={documentId}
          propId={entity.id}
          value={
            (entity.fields.propSheet as PropVisualState | undefined) ?? null
          }
          onChange={value =>
            run('entity.update', {
              entityId: entity.id,
              patch: { fields: { propSheet: value } },
            })
          }
          loadLooks={imageSeams.loadLooks}
          loadSheet={imageSeams.loadSheet}
          uploadSheet={imageSeams.uploadSheet}
          pickImage={imageSeams.pickImage}
        />
      )}
      {productionKind && (
        <ProductionImagesSection
          documentId={documentId}
          projectId={projectId}
          kind={productionKind}
          subjectId={entity.id}
          images={
            Array.isArray(entity.fields.productionImages)
              ? (entity.fields.productionImages as ProductionImage[])
              : []
          }
          onChange={value =>
            run('entity.update', {
              entityId: entity.id,
              patch: { fields: { productionImages: value } },
            })
          }
          characters={host.model
            .entities({ kind: 'character' })
            .map(character => ({ id: character.id, name: character.name }))}
          loadImage={imageSeams.loadImage}
          pickImage={imageSeams.pickImage}
          onChooseStyle={onChooseStyle}
        />
      )}
      {isCharacter && <PolishDialogueSection host={host} entity={entity} />}

      <View>
        <Text style={styles.subHeading}>Appears in</Text>
        {occurrences.length === 0 ? (
          <Text style={styles.subtle}>Not used anywhere yet.</Text>
        ) : null}
        <View style={{ gap: 4 }}>
          {occurrences.map((o, i) => (
            <Btn
              key={`${o.elementId}-${i}`}
              kind='link'
              text={SOURCE_LABEL[o.source]}
              onPress={() => onJumpTo(o.elementId)}
            />
          ))}
        </View>
      </View>

      <View style={styles.divider}>
        {deleteBlocked ? (
          <View style={{ gap: 8 }}>
            <Text style={styles.error}>
              This entity is used elsewhere (a tag, or a scene's location).
              Delete anyway?
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Btn text='Delete anyway' onPress={() => deleteEntity(true)} />
              <Btn text='Cancel' onPress={() => setDeleteBlocked(false)} />
            </View>
          </View>
        ) : (
          <Btn text='Delete' onPress={() => deleteEntity(false)} />
        )}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </DetailFrame>
  );
}

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ gap: 2 }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
    </View>
  );
}

function DangerZone({
  pending,
  setPending,
  promptText,
  deleteText,
  triggerText,
  onDelete,
  triggerTestID,
  deleteTestID,
}: {
  pending: boolean;
  setPending(v: boolean): void;
  promptText: string;
  deleteText: string;
  triggerText: string;
  onDelete(): void;
  triggerTestID?: string;
  deleteTestID?: string;
}) {
  return (
    <View style={styles.divider}>
      {pending ? (
        <View style={{ gap: 8 }}>
          <Text style={styles.error}>{promptText}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn text={deleteText} testID={deleteTestID} onPress={onDelete} />
            <Btn text='Cancel' onPress={() => setPending(false)} />
          </View>
        </View>
      ) : (
        <Btn
          text={triggerText}
          testID={triggerTestID}
          onPress={() => setPending(true)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1 },
  frameBody: { flex: 1 },
  frameBodyContent: {
    padding: 16,
    gap: 16,
    maxWidth: 900,
    width: '100%',
    alignSelf: 'center',
  },
  actionsRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e5e7eb',
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'flex-end',
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    color: '#6b7280',
  },
  subHeading: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    color: '#6b7280',
    marginBottom: 4,
  },
  fieldLabel: { fontSize: 11, color: '#6b7280' },
  subtle: { fontSize: 13, color: '#6b7280', marginTop: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 14,
    color: '#111827',
    backgroundColor: '#fff',
  },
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
  link: { fontSize: 13, color: '#1d4ed8' },
  aliasRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  aliasText: { flex: 1, fontSize: 14, color: '#111827' },
  aliasAdd: { flexDirection: 'row', gap: 8, marginTop: 8 },
  chip: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 5,
    backgroundColor: '#fff',
  },
  chipOn: { backgroundColor: '#262626', borderColor: '#262626' },
  chipText: { fontSize: 14, color: '#262626' },
  chipOnText: { color: '#fff' },
  divider: {
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e5e7eb',
  },
  error: { fontSize: 12, color: '#dc2626' },
});
