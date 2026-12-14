// TEMPORARY: localStorage persistence until the database/API exists.
// Replace these functions with API calls later, keeping the same shape
// (loadOnboarding / saveOnboarding / loadStudentName) so the UI won't change.

const ONBOARDING_KEY = "alcovia:onboarding:v1";
const NAME_KEY = "alcovia:student-name";

export interface StoredOnboarding {
  answers: Record<string, string>;
  currentId: string | null;
}

const EMPTY: StoredOnboarding = { answers: {}, currentId: null };

export function loadOnboarding(): StoredOnboarding {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(ONBOARDING_KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<StoredOnboarding>;
    return {
      answers: parsed.answers ?? {},
      currentId: parsed.currentId ?? null,
    };
  } catch {
    return EMPTY;
  }
}

export function saveOnboarding(value: StoredOnboarding): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ONBOARDING_KEY, JSON.stringify(value));
  } catch {
    // Storage full/blocked: the flow still works in-memory for this visit.
  }
}

export function loadStudentName(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}
