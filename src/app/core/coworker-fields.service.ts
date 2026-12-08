import { Injectable, computed, signal } from '@angular/core';

export interface CoworkerFieldPrefs {
  branchStore: boolean;
}

const KEY = 'uniflow.coworkerFields.v1';

const DEFAULTS: CoworkerFieldPrefs = {
  branchStore: true,
};

/** Which optional co-worker fields the admin uses. */
@Injectable({ providedIn: 'root' })
export class CoworkerFieldsService {
  private readonly prefs = signal<CoworkerFieldPrefs>(this.read());

  readonly showBranchStore = computed(() => this.prefs().branchStore);

  set(field: keyof CoworkerFieldPrefs, enabled: boolean) {
    const next: CoworkerFieldPrefs = { ...this.prefs(), [field]: enabled };
    this.prefs.set(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
  }

  private read(): CoworkerFieldPrefs {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<CoworkerFieldPrefs>;
        return { branchStore: parsed.branchStore ?? DEFAULTS.branchStore };
      }
    } catch {}
    return { ...DEFAULTS };
  }
}
