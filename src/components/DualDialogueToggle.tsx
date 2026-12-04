import {
  useEditorSelection,
  type ScriptEditorHost,
} from '@sudobility/writing_ui_rn';
import { useModelTick } from '../hooks/useModelTick';
import { IconButton } from './IconButton';
import { ViewColumnsIcon } from '../icons';

const SPEECH_ROLES = new Set([
  'character',
  'parenthetical',
  'dialogue',
  'lyrics',
]);

export type DualState =
  { kind: 'off' } | { kind: 'on' } | { kind: 'unavailable'; why: string };

/** Is the element at the caret in a dual pair (`on`), or could `dual.make` pair it with the block before it (`off`)? */
export function dualStateOf(
  host: ScriptEditorHost,
  elementId: string | undefined
): DualState {
  const model = host.model;
  const el = elementId ? model.element(elementId as never) : undefined;
  if (!el)
    return { kind: 'unavailable', why: 'Put the caret in a dialogue block' };
  if (el.dual) return { kind: 'on' };
  const role = model.resolveStyle(el.id).role;
  if (!SPEECH_ROLES.has(role))
    return { kind: 'unavailable', why: 'Put the caret in a dialogue block' };
  // Walk to this block's cue, then require a dialogue block (cue plus speech) right before it.
  const all = model.elements();
  let i = model.indexOf(el.id);
  while (i >= 0 && model.resolveStyle(all[i]!.id).role !== 'character') {
    if (!SPEECH_ROLES.has(model.resolveStyle(all[i]!.id).role))
      return { kind: 'unavailable', why: 'Put the caret in a dialogue block' };
    i--;
  }
  if (i <= 0)
    return {
      kind: 'unavailable',
      why: 'Dual dialogue needs a dialogue block before this one',
    };
  const before = all[i - 1]!;
  if (!SPEECH_ROLES.has(model.resolveStyle(before.id).role))
    return {
      kind: 'unavailable',
      why: 'Dual dialogue needs a dialogue block right before this one',
    };
  return { kind: 'off' };
}

export interface DualDialogueToggleProps {
  host: ScriptEditorHost;
  /** Pre-localized label shown when the toggle is available (on/off). Defaults to `"Dual dialogue"`. */
  label?: string;
}

/**
 * Toggles dual dialogue for the block at the caret (`dual.make` pairs it with the previous block,
 * `dual.clear` unpairs). Native mirror of the web toggle — the web keyboard shortcut (Ctrl/Cmd+Alt+D)
 * and mouse-down caret guard are web-only and dropped; the command is identical.
 */
export function DualDialogueToggle({
  host,
  label = 'Dual dialogue',
}: DualDialogueToggleProps) {
  useModelTick(host);
  const selection = useEditorSelection(host);
  const elementId = selection?.head.elementId;
  const state = dualStateOf(host, elementId);

  const toggle = () => {
    if (!elementId || state.kind === 'unavailable') return;
    host.execute(
      [
        {
          id: state.kind === 'on' ? 'dual.clear' : 'dual.make',
          params: { element: elementId },
        },
      ],
      { kind: 'local-command' }
    );
  };

  return (
    <IconButton
      icon={ViewColumnsIcon}
      label={state.kind === 'unavailable' ? state.why : label}
      active={state.kind === 'on'}
      activeColor='#6d28d9'
      activeTint='#ffffff'
      disabled={state.kind === 'unavailable'}
      testID='dual-toggle'
      onPress={toggle}
    />
  );
}
