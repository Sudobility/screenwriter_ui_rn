import {
  useAiActions as useAiActionsImpl,
  type AiActions,
} from '@sudobility/screenwriter_lib';
import { useCreditPaywall } from '../features/credits/CreditPaywall';

// The shared AI-action engine (availability, consent gate, busy/error, credit balance, run) lives in
// `@sudobility/screenwriter_lib` so the web and native UIs share one implementation. The only UI coupling is
// opening the out-of-credits paywall on `INSUFFICIENT_CREDITS`; this thin wrapper injects that from the native
// CreditPaywall context (the web mirror injects its own). No business logic here.
export { explainAiError, type AiActions } from '@sudobility/screenwriter_lib';

/** Native binding of the shared `useAiActions`: supplies the paywall opener from the CreditPaywall context. */
export function useAiActions(): AiActions {
  const { openPaywall } = useCreditPaywall();
  return useAiActionsImpl({ openPaywall });
}
