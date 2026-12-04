import { StyleSheet, Text, View } from 'react-native';
import type { AiActions } from '@sudobility/screenwriter_lib';
import { Pressable } from 'react-native';

/** Pre-localized copy for {@link AiNotices}; defaults match the web wording verbatim. */
export interface AiNoticesLabels {
  testMode: string;
  unavailable: string;
  consentTitle: string;
  consentBody: string;
  consentAccept: string;
  consentDecline: string;
  dismiss: string;
  credits: (n: number) => string;
}

const DEFAULT_LABELS: AiNoticesLabels = {
  testMode: 'Test mode — these results are canned samples, not real AI output',
  unavailable: 'AI is not configured on this server, so this is unavailable.',
  consentTitle: 'Use AI on your writing?',
  consentBody:
    'To do this, the text or image you choose (a description, selected visual look, story, or script excerpt) is sent to an AI provider, which returns the result. Nothing is applied to your script until you accept it.',
  consentAccept: 'I agree',
  consentDecline: 'Not now',
  dismiss: 'Dismiss',
  credits: n => `Credits: ${n}`,
};

export interface AiNoticesProps {
  ai: AiActions;
  showCredits?: boolean;
  showTestBanner?: boolean;
  labels?: Partial<AiNoticesLabels>;
}

const styles = StyleSheet.create({
  root: { gap: 8 },
  banner: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fbbf24',
    borderRadius: 6,
    padding: 8,
  },
  bannerText: { fontSize: 12, fontWeight: '500', color: '#78350f' },
  muted: { fontSize: 12, color: '#525252' },
  consent: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 6,
    padding: 12,
    backgroundColor: '#ffffff',
    gap: 8,
  },
  consentTitle: { fontWeight: '500', fontSize: 14, color: '#111827' },
  consentBody: { fontSize: 12, color: '#525252' },
  row: { flexDirection: 'row', gap: 8 },
  primary: {
    backgroundColor: '#171717',
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  primaryText: { color: '#ffffff', fontSize: 14 },
  btn: {
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  btnText: { fontSize: 12, color: '#111827' },
  error: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: 6,
    padding: 8,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
  },
  errorText: { fontSize: 12, color: '#991b1b', flex: 1 },
  errorDismiss: {
    fontSize: 12,
    color: '#991b1b',
    textDecorationLine: 'underline',
  },
  credits: { fontSize: 11, color: '#737373' },
});

/**
 * The status lines every AI action UI shows the same way: test-mode banner, "not configured", the consent
 * notice (the API refuses an action until the user accepts it), the last error, and the credit balance.
 * Native mirror of the web `AiNotices`; copy is injectable via `labels` (English defaults match web).
 */
export function AiNotices({
  ai,
  showCredits = false,
  showTestBanner = true,
  labels,
}: AiNoticesProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  return (
    <View
      style={styles.root}
      accessibilityLabel='ai-notices'
      testID='ai-notices'
    >
      {showTestBanner && ai.mode === 'fixture' ? (
        <View
          style={styles.banner}
          testID='ai-action-test-banner'
          accessibilityRole='alert'
        >
          <Text style={styles.bannerText}>{l.testMode}</Text>
        </View>
      ) : null}
      {ai.loaded && !ai.available ? (
        <Text style={styles.muted} testID='ai-action-unavailable'>
          {l.unavailable}
        </Text>
      ) : null}
      {ai.needsConsent ? (
        <View
          style={styles.consent}
          testID='ai-consent'
          accessibilityLabel='AI consent'
        >
          <Text style={styles.consentTitle}>{l.consentTitle}</Text>
          <Text style={styles.consentBody}>{l.consentBody}</Text>
          <View style={styles.row}>
            <Pressable
              style={styles.primary}
              testID='ai-consent-accept'
              onPress={() => void ai.acceptConsent()}
            >
              <Text style={styles.primaryText}>{l.consentAccept}</Text>
            </Pressable>
            <Pressable
              style={styles.btn}
              testID='ai-consent-decline'
              onPress={ai.declineConsent}
            >
              <Text style={styles.btnText}>{l.consentDecline}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {ai.error ? (
        <View
          style={styles.error}
          testID='ai-action-error'
          accessibilityRole='alert'
        >
          <Text style={styles.errorText}>{ai.error.message}</Text>
          <Pressable onPress={ai.clearError}>
            <Text style={styles.errorDismiss}>{l.dismiss}</Text>
          </Pressable>
        </View>
      ) : null}
      {showCredits && ai.credits !== null ? (
        <Text style={styles.credits} testID='ai-credits'>
          {l.credits(ai.credits)}
        </Text>
      ) : null}
    </View>
  );
}
