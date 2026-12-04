import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  useEditorSelection,
  type ScriptEditorHost,
} from '@sudobility/writing_ui_rn';
import { useAi, type ClipboardText } from '@sudobility/screenwriter_lib';
import {
  useAcceptAiConsent,
  useAiConsent,
} from '@sudobility/screenwriter_client';
import { useModelTick } from '../../hooks/useModelTick';
import { AiRunButton } from '../AiRunButton';
import { ChevronLeftIcon, XMarkIcon } from '../../icons';
import { actionById } from './actions';
import { AiListScreen } from './AiListScreen';
import type { AiWizardCtx } from './shared';

export interface AiWizardProps {
  documentId: string;
  host: ScriptEditorHost;
  onJumpTo(sceneId: string): void;
  onViewStoryboard(sceneId: string): void;
  onClose(): void;
  /** Forwarded to Smart paste so it can read the device clipboard (app injects it). */
  readClipboard?: () => Promise<ClipboardText>;
}

type Screen =
  { kind: 'list' } | { kind: 'options'; actionId: string; title: string };

/** The panel-global banners: test-mode notice + shared AI error / consent prompt. */
function AiBanners({ ctx }: { ctx: AiWizardCtx }) {
  const { ai } = ctx;
  const consent = useAiConsent();
  const acceptConsent = useAcceptAiConsent();
  const mode = ai.status?.mode;
  const consentNeeded = ai.error?.code === 'AI_CONSENT_REQUIRED';
  const otherError = ai.error && ai.error.code !== 'AI_CONSENT_REQUIRED';
  if (mode !== 'fixture' && !consentNeeded && !otherError) return null;
  return (
    <View style={styles.banners}>
      {mode === 'fixture' ? (
        <View style={styles.testBanner}>
          <Text style={styles.testText}>
            Test mode — these results are canned samples, not real AI output
          </Text>
        </View>
      ) : null}
      {consentNeeded ? (
        <View style={styles.consent} accessibilityLabel='AI consent'>
          <Text style={styles.consentTitle}>Use AI on your writing?</Text>
          <Text style={styles.consentBody}>
            To review or polish, the script text is sent to an AI provider,
            which returns notes or suggestions. Nothing changes until you accept
            a suggestion.
          </Text>
          <View style={styles.row}>
            <AiRunButton
              label='I agree'
              disabled={acceptConsent.isPending || !consent.data}
              onPress={async () => {
                if (!consent.data) return;
                await acceptConsent.mutateAsync({
                  version: consent.data.currentVersion,
                });
                ai.clearError();
              }}
            />
            <AiRunButton
              label='Not now'
              variant='secondary'
              onPress={ai.clearError}
            />
          </View>
        </View>
      ) : null}
      {otherError ? (
        <View style={styles.error}>
          <Text style={styles.errorText}>{ai.error!.message}</Text>
          <Pressable onPress={ai.clearError} accessibilityLabel='Dismiss'>
            <Text style={styles.dismiss}>Dismiss</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/**
 * The AI panel as a wizard: screen 1 is a searchable, grouped list of actions; selecting one opens its
 * screen, which holds that action's options, the execute button, and its results. This is the panel BODY
 * (nav bar + banners + the current screen); the app renders it inside its own drawer/modal. It mounts
 * fresh each time the AI panel is shown, so it starts at the list.
 *
 * (The web uses a `SlidingPanel` stack; here a local list↔options stack is equivalent — no action pushes
 * further screens — and keeps the body free of the app's outer drawer.)
 */
export function AiWizard({
  documentId,
  host,
  onJumpTo,
  onViewStoryboard,
  onClose,
  readClipboard,
}: AiWizardProps) {
  const ai = useAi(documentId);
  useModelTick(host);
  const selection = useEditorSelection(host);
  const scene = useMemo(() => {
    const id = selection?.head.elementId;
    const s = id ? host.model.sceneOf(id as never) : null;
    return s ? { id: String(s.id), heading: s.headingText } : null;
  }, [host, selection]);

  const [screen, setScreen] = useState<Screen>({ kind: 'list' });
  const ctx: AiWizardCtx = {
    documentId,
    host,
    ai,
    scene,
    onJumpTo,
    onViewStoryboard,
    readClipboard,
  };
  const usable = ai.status?.available === true;

  const back = () => setScreen({ kind: 'list' });
  const action =
    screen.kind === 'options' ? actionById(screen.actionId) : undefined;

  return (
    <View style={styles.root} accessibilityLabel='AI'>
      <View style={styles.bar}>
        {screen.kind === 'options' ? (
          <Pressable
            style={styles.iconBtn}
            onPress={back}
            accessibilityLabel='Back'
          >
            <ChevronLeftIcon size={20} color='#6b7280' />
          </Pressable>
        ) : null}
        <Text style={styles.title} numberOfLines={1}>
          {screen.kind === 'options' ? screen.title : 'AI'}
        </Text>
        <Pressable
          style={styles.iconBtn}
          onPress={onClose}
          accessibilityLabel='Close'
        >
          <XMarkIcon size={20} color='#6b7280' />
        </Pressable>
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
        <AiBanners ctx={ctx} />
        {screen.kind === 'list' ? (
          !ai.loaded ? (
            <Text style={styles.muted}>
              Checking whether AI is available...
            </Text>
          ) : !usable ? (
            <View style={styles.unavailable}>
              <Text style={styles.unavailableTitle}>
                AI is not configured on this server.
              </Text>
              <Text style={styles.muted}>
                Review and polish need an AI provider. Ask whoever runs the
                server to set it up, then reopen this panel.
              </Text>
            </View>
          ) : (
            <AiListScreen
              onOpen={a =>
                setScreen({ kind: 'options', actionId: a.id, title: a.title })
              }
            />
          )
        ) : action ? (
          <action.Options ctx={ctx} />
        ) : (
          <Text style={styles.muted}>Unknown action.</Text>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fafafa' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e5e7eb',
    backgroundColor: '#fff',
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1, fontSize: 16, fontWeight: '600', color: '#111827' },
  scroll: { flex: 1, minHeight: 0 },
  body: { padding: 12, gap: 12 },
  banners: { gap: 12 },
  testBanner: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fbbf24',
    borderRadius: 6,
    padding: 8,
  },
  testText: { fontSize: 13, fontWeight: '500', color: '#78350f' },
  consent: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 6,
    backgroundColor: '#fff',
    padding: 12,
    gap: 8,
  },
  consentTitle: { fontSize: 14, fontWeight: '500', color: '#111827' },
  consentBody: { fontSize: 12, color: '#4b5563' },
  row: { flexDirection: 'row', gap: 8 },
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: 6,
    padding: 8,
  },
  errorText: { flex: 1, fontSize: 13, color: '#991b1b' },
  dismiss: { fontSize: 12, textDecorationLine: 'underline', color: '#991b1b' },
  muted: { fontSize: 12, color: '#6b7280' },
  unavailable: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 6,
    backgroundColor: '#fff',
    padding: 12,
    gap: 4,
  },
  unavailableTitle: { fontSize: 14, fontWeight: '500', color: '#111827' },
});
