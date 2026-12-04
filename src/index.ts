/**
 * `@sudobility/screenwriter_ui_rn` — the presentational ViaInk screenwriter UI
 * for React Native apps, the native mirror of `@sudobility/screenwriter_ui`.
 *
 * Components hold no business logic, no network, and no localized strings:
 *  - state comes from `@sudobility/screenwriter_lib` hooks,
 *  - strings are passed in (plain props, a `labels` object, or the injected
 *    `Localizer`),
 *  - the screenplay editor is `@sudobility/writing_ui_rn`,
 *  - and navigation goes through the {@link useNavigator} contract (never a
 *    navigation library directly).
 *
 * The 12 web *pages* are NOT mirrored here — those become native screens in the
 * app shell (`screenwriter_app_rn`), which wires them to the concrete Navigator.
 * This package ports the reusable editor panels, catalog, AI-assist surfaces and
 * the shared seams (localization, navigation, config/host contracts).
 *
 * The public surface grows as each component-porting wave lands.
 */

// Navigation contract (the app supplies the concrete Navigator bound to this registry).
export { NavigatorProvider, useNavigator } from './navigation/navigator';
export { screenwriterRoutes } from './navigation/routes';
export type {
  ScreenwriterRoutes,
  ScreenwriterNavigator,
  ScreenwriterRouteName,
} from './navigation/routes';

// Localization seam — the consuming app injects a `Localizer` (e.g. react-i18next backed).
export {
  LocalizationProvider,
  useLocalization,
  type Localizer,
  type LocalizeOptions,
} from './localization/localization';

// ── Ported presentational components, one wave at a time. ──

// Wave 1 — leaf chrome (no screenwriter_lib dependency).
export { IconButton, type IconButtonProps } from './components/IconButton';
export { PanelFrame, type PanelFrameProps } from './components/PanelFrame';

// Internal heroicon set (24/outline), each an IconButton-compatible `(props:{size,color})=>ReactNode`.
export * as icons from './icons';
export type { IconProps } from './icons';

// Shared editor hook: re-render on model change (read `host.model` during render).
export { useModelTick } from './hooks/useModelTick';

// Wave 2 — presentational leaves + editor toggles.
export { WordDiff, type WordDiffProps } from './components/WordDiff';
export {
  AiNotices,
  type AiNoticesProps,
  type AiNoticesLabels,
} from './components/AiNotices';
export {
  DualDialogueToggle,
  dualStateOf,
  type DualDialogueToggleProps,
  type DualState,
} from './components/DualDialogueToggle';
export {
  SceneOmitToggle,
  currentScene,
  type SceneOmitToggleProps,
} from './components/SceneOmitToggle';

// Wave 3 — self-contained panels (StylePicker is covered by writing_ui_rn's ElementStylePicker).
export {
  FixFormattingButton,
  type FixFormattingButtonProps,
} from './components/FixFormattingButton';
export {
  ConversionReportView,
  type ConversionReportLabels,
} from './components/ConversionReportView';
export {
  LockingSection,
  type LockingSectionLabels,
} from './components/LockingSection';

// AI seam: the paywall contract (app injects the concrete store UI) + the native useAiActions binding.
export {
  CreditPaywallProvider,
  useCreditPaywall,
  type CreditPaywallContextValue,
} from './features/credits/CreditPaywall';
export {
  useAiActions,
  explainAiError,
  type AiActions,
} from './hooks/useAiActions';

// Shared AI-panel primitives.
export {
  ChipSelect,
  type ChipSelectProps,
  type ChipOption,
} from './components/ChipSelect';
export { AiRunButton, type AiRunButtonProps } from './components/AiRunButton';

// Wave 4 — AI sections (on the shared lib flows + AI seam).
export { ToneSection, type ToneSectionLabels } from './components/ToneSection';
export {
  LoglineSynopsisSection,
  type LoglineSynopsisLabels,
} from './components/LoglineSynopsisSection';

// Wave 5 — AI text sections (chat, alternates, agent, voice).
export {
  AgentActSection,
  type AgentActLabels,
} from './components/AgentActSection';
export {
  AlternatesSection,
  type AlternatesLabels,
} from './components/AlternatesSection';
export {
  AssistantSection,
  type AssistantLabels,
} from './components/AssistantSection';
export {
  CharacterInterviewBox,
  type CharacterInterviewLabels,
} from './components/CharacterInterviewBox';
export {
  GenerateSkeletonBox,
  type GenerateSkeletonLabels,
} from './components/GenerateSkeletonBox';
export {
  VoiceProfileBox,
  type VoiceProfileLabels,
} from './components/VoiceProfileBox';

// Wave 6 — AI sections over scenes (shots, beats, breakdown, revision, tension, note fixes).
export {
  AssignBeatSection,
  type AssignBeatLabels,
} from './components/AssignBeatSection';
export {
  InsertShotsSection,
  type InsertShotsLabels,
} from './components/InsertShotsSection';
export { NoteFixes, type NoteFixesLabels } from './components/NoteFixes';
export {
  RevisionSummarySection,
  type RevisionSummaryLabels,
} from './components/RevisionSummarySection';
export {
  ScriptBreakdownSection,
  type ScriptBreakdownLabels,
} from './components/ScriptBreakdownSection';
export {
  TensionCurveSection,
  type TensionCurveLabels,
} from './components/TensionCurveSection';

// Wave 7 — generation + polish + smart paste (preview-then-apply).
export {
  GenerateScriptSection,
  type GenerateScriptLabels,
} from './components/GenerateScriptSection';
export {
  PolishDialogueSection,
  type PolishDialogueLabels,
} from './components/PolishDialogueSection';
export {
  PolishSceneSection,
  type PolishSceneLabels,
} from './components/PolishSceneSection';
export {
  SmartPasteSection,
  type SmartPasteKind,
} from './components/SmartPasteSection';

// Wave 8 — image / sheet cluster (byte+crop+upload+pick seams injected; AI generate via lib flows).
export { ImageTile, type ImageTileLabels } from './components/ImageTile';
export { ImageUploadButton } from './components/ImageUploadButton';
export {
  CharacterSheetSection,
  type CharacterSheetLabels,
} from './components/CharacterSheetSection';
export {
  LocationSheetSection,
  type LocationSheetLabels,
} from './components/LocationSheetSection';
export {
  PropSheetSection,
  type PropSheetLabels,
} from './components/PropSheetSection';
export {
  StoryboardSection,
  type StoryboardSectionLabels,
} from './components/StoryboardSection';
export {
  GenerateStoryboardButton,
  type GenerateStoryboardLabels,
} from './components/GenerateStoryboardButton';
export {
  StoryboardDetail,
  type StoryboardDetailLabels,
} from './components/StoryboardDetail';
export {
  ProductionImagesSection,
  type ProductionImagesLabels,
  type ProductionKind,
  type ProductionImage,
} from './components/ProductionImagesSection';

// Wave 9 — catalog / panels (lists, forms, menus over lib data + commands; platform seams injected).
export {
  CommentsPanel,
  type CommentsPanelProps,
} from './components/CommentsPanel';
export { SnapshotsPanel } from './components/SnapshotsPanel';
export { RevisionsPanel, RevisionIndicator } from './components/RevisionsPanel';
export {
  TitlePagePanel,
  type TitlePageLabels,
} from './components/TitlePagePanel';
export { PageSetupPanel } from './components/PageSetupPanel';
export {
  ExportMenu,
  type DownloadBytes,
  type DescribeError,
} from './components/ExportMenu';
export {
  TechniqueMenu,
  type TechniqueMenuLabels,
} from './components/TechniqueMenu';
export {
  ImportScript,
  type PickedFile,
  type PickTextFile,
} from './components/ImportScript';
export { InsertShotButton } from './components/InsertShotButton';
export { CharacterSkeletonEditor } from './components/CharacterSkeletonEditor';
export { ProjectStyleSettings } from './components/ProjectStyleSettings';

// Wave 10 — AI wizard (searchable action list → per-action screen; hosts the ported AI sections).
export { AiWizard, type AiWizardProps } from './components/ai/AiWizard';
export { AiListScreen } from './components/ai/AiListScreen';
export {
  AI_ACTIONS,
  GROUP_LABEL,
  GROUP_ORDER,
  actionById,
  useFilteredGroups,
  type AiAction,
  type AiGroup,
} from './components/ai/actions';
export type { AiWizardCtx, AiHook } from './components/ai/shared';

// Wave 11 — editor shell + project-wide search.
export {
  EditorSidebar,
  type EditorSidebarProps,
} from './components/EditorSidebar';
export {
  EntityDetailView,
  type EntityDetailViewProps,
  type EntityImageSeams,
} from './components/EntityDetailView';
export { BeatBoardCanvas } from './components/BeatBoardCanvas';
export {
  FindReplaceBar,
  type FindReplaceBarProps,
  type FindReplaceLabels,
} from './components/FindReplaceBar';
export { createProviders, type FindNav } from './util/search/providers';
export {
  compareOrder,
  type SearchHit,
  type SearchProvider,
  type SearchOptions,
} from './util/search/types';
