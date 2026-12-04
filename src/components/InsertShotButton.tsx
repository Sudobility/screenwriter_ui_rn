import {
  useEditorSelection,
  type ScriptEditorHost,
} from '@sudobility/writing_ui_rn';
import { insertShot, shotStyleId } from '@sudobility/screenwriter_lib';
import { useModelTick } from '../hooks/useModelTick';
import { IconButton } from './IconButton';
import { FilmIcon } from '../icons';

/**
 * Script-toolbar action: insert a SHOT heading at the caret. Adds a `shot`-role element (empty, for the writer to
 * type the heading) plus a linked shot record, so the shot can be storyboarded. Disabled if the caret is not in a
 * scene or the template has no shot style. Native mirror of the web `InsertShotButton`.
 */
export function InsertShotButton({
  host,
  label,
}: {
  host: ScriptEditorHost;
  label?: string;
}) {
  useModelTick(host);
  const selection = useEditorSelection(host);
  const caretId = selection?.head.elementId
    ? String(selection.head.elementId)
    : null;
  const scene = caretId ? host.model.sceneOf(caretId as never) : null;
  const canInsert = !!scene && !!caretId && !!shotStyleId(host);

  const insert = () => {
    if (!scene || !caretId) return;
    // Insert after the caret line (or after the heading if the caret is on the heading itself).
    const after = caretId === String(scene.id) ? String(scene.id) : caretId;
    insertShot(host, String(scene.id), after, { label: '' });
  };

  return (
    <IconButton
      icon={FilmIcon}
      label={label ?? 'Insert a SHOT heading at the caret'}
      disabled={!canInsert}
      testID='insert-shot'
      onPress={insert}
    />
  );
}
