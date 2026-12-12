const stages = ['welcome', 'name', 'category', 'category-added', 'account'] as const;
export type SetupStage = (typeof stages)[number];

function setupKey(email: string) {
  return 'spendora.setup.' + email.trim().toLowerCase();
}

export function readSetup(email: string): SetupStage | null {
  try {
    const saved = localStorage.getItem(setupKey(email));
    return stages.find((stage) => stage === saved) ?? null;
  } catch {
    return null;
  }
}

export function saveSetup(email: string, stage: SetupStage | null) {
  try {
    if (stage) localStorage.setItem(setupKey(email), stage);
    else localStorage.removeItem(setupKey(email));
  } catch {
    // The walkthrough can still be run from Settings when storage is unavailable.
  }
}

export interface GuidedEditor {
  step: 1 | 2 | 3;
  description: string;
  submitLabel: string;
  onSkip: () => void;
  onSaved: () => void;
}
