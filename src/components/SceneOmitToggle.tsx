import {
  useEditorSelection,
  type ScriptEditorHost,
} from '@sudobility/writing_ui_rn';
import { useModelTick } from '../hooks/useModelTick';
import { IconButton } from './IconButton';
import { EyeSlashIcon } from '../icons';

/** The scene containing the caret, and whether it is omitted. */
export function currentScene(
  host: ScriptEditorHost,
  elementId: string | undefined
): { id: string; omitted: boolean } | null {
  if (!elementId) return null;
  const scene = host.model.sceneOf(elementId as never);
  return scene ? { id: String(scene.id), omitted: scene.omitted } : null;
}

export interface SceneOmitToggleProps {
  host: ScriptEditorHost;
  /** Pre-localized labels. Default to English. */
  labels?: { omit: string; restore: string };
}

/**
 * Omit / Restore the scene at the caret (`scene.setOmitted`). Native mirror of the web toggle — the web
 * keyboard shortcut (Ctrl/Cmd+Alt+O) and mouse-down caret guard are web-only and dropped.
 */
export function SceneOmitToggle({
  host,
  labels = { omit: 'Omit scene', restore: 'Restore scene' },
}: SceneOmitToggleProps) {
  useModelTick(host);
  const selection = useEditorSelection(host);
  const scene = currentScene(host, selection?.head.elementId);

  const toggle = () => {
    if (!scene) return;
    host.execute(
      [
        {
          id: 'scene.setOmitted',
          params: { scene: scene.id, omitted: !scene.omitted },
        },
      ],
      { kind: 'local-command' }
    );
  };

  return (
    <IconButton
      icon={EyeSlashIcon}
      label={scene?.omitted ? labels.restore : labels.omit}
      active={scene?.omitted === true}
      activeColor='#d97706'
      activeTint='#ffffff'
      disabled={!scene}
      testID='omit-toggle'
      onPress={toggle}
    />
  );
}
