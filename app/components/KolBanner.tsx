"use client";

import { useFlow } from "../flow-context";
import { ShieldIcon } from "./icons";

// SPEC.md's own disclosure copy names a person ("You arrived via [KOL Alex]'s
// content"), not a raw ?ref= slug — this maps known demo referral codes to a
// display name and falls back to a readable title-cased version of unknown
// ones, so the banner never surfaces "kol_alex" verbatim to a real user.
const KNOWN_KOLS: Record<string, string> = {
  kol_alex: "KOL Alex",
};

// The capture-time MAX_REF_LENGTH (64 raw chars) still lets a single long
// garbage word wrap to 3 lines on a 320-390px viewport, dominating the hero
// above real content — found live via scripts/check-long-kol-ref.mjs against
// a 300-char ?ref= value. Cap the *formatted* display name too so the
// banner stays a one-line trust element regardless of what the raw ref
// contains; legitimate short KOL names (e.g. "KOL Alex") are unaffected.
const MAX_DISPLAY_NAME_LENGTH = 24;

function formatKolName(ref: string): string {
  // Referral values are user-editable URL input. Keep bidirectional controls,
  // zero-width characters, and punctuation out of the displayed identity so
  // the unverified label cannot be made to read as a different partner.
  const safeRef = ref.replace(/[^a-z0-9 _-]/gi, "").trim();
  if (!safeRef) return "a partner";
  const normalized = safeRef.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(KNOWN_KOLS, normalized)) return KNOWN_KOLS[normalized];
  // Only strip "kol" when it's followed by a separator (the demo's own
  // "kol_alex"-style prefix convention) — an optional separator here would
  // also strip "kol" from a real code that merely starts with those three
  // letters (e.g. "kolohe_surf" -> "Ohe Surf" instead of "Kolohe Surf").
  const words = safeRef
    .replace(/^kol[_-]/i, "")
    .split(/[_-]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
  const name = words.length ? words.join(" ") : "a partner";
  return name.length > MAX_DISPLAY_NAME_LENGTH
    ? `${name.slice(0, MAX_DISPLAY_NAME_LENGTH).trimEnd()}…`
    : name;
}

// UX improvement #5: persistent compliance/trust disclosure, not a
// marketing widget. Reads from flow state so it survives navigation even
// once the ?ref= param is gone from the URL. A deposit's own `kolRef` is
// the durable, server-persisted source of truth (sessionStorage flow state
// is per-tab and can be gone by the time someone opens a status link in a
// new tab or after it's reloaded) — pass it in explicitly to prefer it.
export function KolBanner({ kolRef: kolRefProp }: { kolRef?: string | null } = {}) {
  const { kolRef: flowKolRef } = useFlow();
  const kolRef = kolRefProp ?? flowKolRef;
  if (!kolRef) return null;

  return (
    <div className="banner-accent flex w-full items-start gap-2.5">
      <ShieldIcon className="mt-0.5 h-4 w-4 shrink-0 text-accent-300" />
      <span className="min-w-0 [overflow-wrap:anywhere] text-accent-200">
        Referral link label: <strong className="text-accent-200">{formatKolName(kolRef)}</strong>.
        This label comes from the link and does not verify an endorsement.
        Exchange O is independent — deposit and trading decisions are yours
        alone.
      </span>
    </div>
  );
}

export function MockedBadge({ children }: { children: React.ReactNode }) {
  return (
    <div className="banner-accent w-full">
      <strong>Mocked for this PoC:</strong> {children}
    </div>
  );
}
