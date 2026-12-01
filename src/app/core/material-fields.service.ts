import { Injectable, computed, signal } from '@angular/core';

export interface MaterialFieldPrefs {
  size: boolean;
  color: boolean;
  value: boolean;
}

const KEY = 'uniflow.materialFields.v1';

const DEFAULTS: MaterialFieldPrefs = {
  size: true,
  color: true,
  value: true,
};

@Injectable({ providedIn: 'root' })
export class MaterialFieldsService {
  private readonly prefs = signal<MaterialFieldPrefs>(this.read());

  readonly showSize = computed(() => this.prefs().size);
  readonly showColor = computed(() => this.prefs().color);
  readonly showValue = computed(() => this.prefs().value);

  set(field: keyof MaterialFieldPrefs, visible: boolean) {
    const next: MaterialFieldPrefs = { ...this.prefs(), [field]: visible };
    this.prefs.set(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
  }

  private read(): MaterialFieldPrefs {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<MaterialFieldPrefs>;
        return {
          size: parsed.size ?? DEFAULTS.size,
          color: parsed.color ?? DEFAULTS.color,
          value: parsed.value ?? DEFAULTS.value,
        };
      }
    } catch {}
    return { ...DEFAULTS };
  }
}
