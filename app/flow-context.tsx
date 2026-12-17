"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useAccount } from "wagmi";

// Ephemeral, client-only state carried between the routed steps of the
// deposit flow (mock login identity, draft amount, KOL attribution).
// Backed by sessionStorage so a refresh mid-flow doesn't lose progress.
// This is NOT the deposit record itself — that only exists server-side
// once the user actually signs (see lib/store.ts).

interface FlowState {
  kolRef: string | null;
  mockIdentity: string | null; // e.g. "demo@exchangeo.test" or a wallet address
  draftAmount: string;
  addressConfirmed: boolean; // set once the user checks the box on /deposit/confirm
}

const DEFAULT_STATE: FlowState = {
  kolRef: null,
  mockIdentity: null,
  draftAmount: "",
  addressConfirmed: false,
};

const STORAGE_KEY = "exo_flow_state";

interface FlowContextValue extends FlowState {
  hydrated: boolean;
  setKolRef: (ref: string | null) => void;
  setMockIdentity: (identity: string | null) => void;
  setDraftAmount: (amount: string) => void;
  setAddressConfirmed: (confirmed: boolean) => void;
}

const FlowContext = createContext<FlowContextValue | null>(null);

export function FlowProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<FlowState>(DEFAULT_STATE);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        setState({
          ...DEFAULT_STATE,
          // Restore only typed fields: objects cannot render as identities,
          // and truthy strings must never count as address confirmation.
          mockIdentity: typeof saved?.mockIdentity === "string" ? saved.mockIdentity : null,
          draftAmount: typeof saved?.draftAmount === "string" ? saved.draftAmount : "",
          // Confirmation must be tied to the funding wallet that was shown.
          // The stored value has no wallet identity, so it cannot safely be
          // reused after a reload/reconnect may have selected another account.
          addressConfirmed: false,
          // A malformed saved referral must not crash the disclosure formatter.
          kolRef: typeof saved?.kolRef === "string" ? saved.kolRef : null,
        });
      }
    } catch {
      // ignore — sessionStorage unavailable, fall back to defaults
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }, [state, hydrated]);

  // "Signing in as" was captured once at login time. If the identity is a
  // wallet address and the user switches accounts in their wallet extension
  // mid-flow, the connected signer (used for "funds coming from" and the
  // actual approve/transfer calls) would silently drift from the displayed
  // identity — exactly the confusion wallet-role labeling exists to prevent.
  // Keep a wallet-based identity pinned to whichever wallet is actually
  // connected; re-confirming the destination address if it changes under them.
  const { address } = useAccount();
  const previousAddress = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!hydrated) return;
    // Destination accounts are derived from the funding wallet, even when
    // the mock login identity is an email. A wallet switch must invalidate
    // the confirmation in every login mode, or approval can skip the new
    // destination review.
    if (previousAddress.current && previousAddress.current.toLowerCase() !== address?.toLowerCase()) {
      setState((s) => ({ ...s, addressConfirmed: false }));
    }
    previousAddress.current = address;
    if (!address) return;
    setState((s) => {
      if (s.mockIdentity && s.mockIdentity.startsWith("0x") && s.mockIdentity.toLowerCase() !== address.toLowerCase()) {
        return { ...s, mockIdentity: address, addressConfirmed: false };
      }
      return s;
    });
  }, [address, hydrated]);

  const value: FlowContextValue = {
    ...state,
    hydrated,
    setKolRef: (kolRef) =>
      setState((s) => (s.kolRef === kolRef ? s : { ...s, kolRef })),
    setMockIdentity: (mockIdentity) => setState((s) => ({ ...s, mockIdentity })),
    // Changing the amount re-requires address confirmation — don't let a
    // confirmation from a previous deposit amount silently carry over.
    setDraftAmount: (draftAmount) =>
      setState((s) => ({ ...s, draftAmount, addressConfirmed: false })),
    setAddressConfirmed: (addressConfirmed) =>
      setState((s) => ({ ...s, addressConfirmed })),
  };

  return <FlowContext.Provider value={value}>{children}</FlowContext.Provider>;
}

export function useFlow(): FlowContextValue {
  const ctx = useContext(FlowContext);
  if (!ctx) throw new Error("useFlow must be used within FlowProvider");
  return ctx;
}
