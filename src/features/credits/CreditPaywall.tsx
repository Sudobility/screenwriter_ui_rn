import { createContext, useContext, type ReactNode } from 'react';

/**
 * The out-of-credits paywall seam. An AI action refused for want of credits
 * (`INSUFFICIENT_CREDITS`, surfaced by `useAiActions`) opens the store rather than only reporting an error.
 *
 * On web the provider also renders the store dialog; on native the concrete store/paywall UI (RevenueCat-backed)
 * lives in the app shell (`screenwriter_app_rn`), so this provider only carries the injected openers. The default
 * context is a no-op, so an AI component rendered outside a provider (e.g. a unit test) is safe.
 */
export interface CreditPaywallContextValue {
  /** Opens the store because a job was refused for credits. */
  openPaywall: () => void;
  /** Closes it without buying. */
  closePaywall: () => void;
}

const CreditPaywallContext = createContext<CreditPaywallContextValue>({
  openPaywall: () => {},
  closePaywall: () => {},
});

/** The app supplies the concrete openers (its own store/paywall UI lives in the app shell). */
export function CreditPaywallProvider({
  value,
  children,
}: {
  value: CreditPaywallContextValue;
  children: ReactNode;
}) {
  return (
    <CreditPaywallContext.Provider value={value}>
      {children}
    </CreditPaywallContext.Provider>
  );
}

export function useCreditPaywall(): CreditPaywallContextValue {
  return useContext(CreditPaywallContext);
}
