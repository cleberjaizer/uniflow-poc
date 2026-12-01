import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ActionError, ActionType, ItemStatus } from '../../core/models';
import { DataService } from '../../core/data.service';
import { LangService } from '../../core/lang.service';
import { BarcodeInput } from '../../shared/barcode-input';
import { StatusBadge } from '../../shared/status-badge';
import { ActionDef, ActionSelector, ScanAction } from './action-selector';

const HISTORY_KEYS: Record<ActionType, string> = {
  registry: 'history.registry',
  checkout: 'history.checkout',
  checkin: 'history.checkin',
  'laundry-in': 'history.laundryIn',
  'laundry-out': 'history.laundryOut',
  lost: 'history.lost',
  damaged: 'history.damaged',
  retired: 'history.retired',
};

interface CheckHistoryRow {
  id: string;
  at: string;
  type: ActionType;
  coworker: string;
}

interface Feedback {
  ok: boolean;
  kind?: 'action' | 'check';
  error?: ActionError | 'notInMaterialsList';
  item?: string;
  size?: string;
  color?: string;
  barcode?: string;
  status?: ItemStatus;
  coworker?: string;
  history?: CheckHistoryRow[];
}

@Component({
  selector: 'app-actions',
  imports: [DatePipe, TranslocoPipe, BarcodeInput, ActionSelector, StatusBadge],
  templateUrl: './actions.html',
})
export class Actions {
  data = inject(DataService);
  lang = inject(LangService);
  historyKeys = HISTORY_KEYS;
  type = signal<ScanAction>('checkout');
  coworkerId = signal('');
  feedback = signal<Feedback | null>(null);
  canScan = computed(() => this.type() !== 'checkout' || !!this.coworkerId());

  selector = viewChild.required(ActionSelector);
  scanner = viewChild.required(BarcodeInput);

  actions: ActionDef[] = [
    { type: 'checkout', key: 'actions.checkout', icon: '⬆️' },
    { type: 'checkin', key: 'actions.checkin', icon: '⬇️' },
    { type: 'laundry-in', key: 'actions.laundryIn', icon: '🧺' },
    { type: 'laundry-out', key: 'actions.laundryOut', icon: '✅' },
    { type: 'check', key: 'actions.check', icon: '🔍', advanced: true },
    { type: 'lost', key: 'actions.lost', icon: '❓', advanced: true },
    { type: 'damaged', key: 'actions.damaged', icon: '🛠️', advanced: true },
    { type: 'retired', key: 'actions.retired', icon: '🗑️', advanced: true },
  ];

  resetForm() {
    this.coworkerId.set('');
    this.feedback.set(null);
    this.scanner().reset();
  }

  onActionSelected(action: ScanAction) {
    this.resetForm();
    if (action !== 'checkout') {
      queueMicrotask(() => this.scanner().focus());
    }
  }

  onCoworkerChange(id: string) {
    this.coworkerId.set(id);
    if (id) {
      queueMicrotask(() => this.scanner().focus());
    }
  }

  onCameraActive(active: boolean) {
    if (active) {
      this.feedback.set(null);
    }
    this.selector().onCameraChanged(active);
  }

  run(barcode: string) {
    const current = this.type();
    if (current === 'check') {
      const found = this.data.findMaterial(barcode);
      if (!found) {
        this.feedback.set({ ok: false, error: 'notInMaterialsList' });
      } else {
        const history = this.data
          .history()
          .filter((h) => h.materialId === found.id)
          .map((h) => ({
            id: h.id,
            at: h.at,
            type: h.type,
            coworker: this.data.coworkerById(h.coworkerId)?.name ?? '',
          }));
        this.feedback.set({
          ok: true,
          kind: 'check',
          item: found.type,
          size: found.size,
          color: found.color,
          barcode: found.barcode,
          status: found.status,
          coworker: this.data.coworkerById(found.holderId)?.name,
          history,
        });
      }
      this.scanner().stop();
      return;
    }

    const res = this.data.perform(current, barcode, this.coworkerId() || undefined);
    this.feedback.set(
      res.ok
        ? {
            ok: true,
            kind: 'action',
            item: res.material.type,
            size: res.material.size,
            color: res.material.color,
            barcode: res.material.barcode,
            coworker: res.coworker?.name,
          }
        : { ok: false, error: res.error },
    );
    this.scanner().stop();
  }
}
