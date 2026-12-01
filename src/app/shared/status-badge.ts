import { Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ItemStatus } from '../core/models';

const CLASSES: Record<ItemStatus, string> = {
  available: 'bg-emerald-100 text-emerald-700',
  'checked-out': 'bg-amber-100 text-amber-700',
  'laundry-pending': 'bg-violet-100 text-violet-700',
  'in-laundry': 'bg-sky-100 text-sky-700',
  lost: 'bg-red-100 text-red-700',
  damaged: 'bg-orange-100 text-orange-700',
  retired: 'bg-slate-200 text-slate-600',
};

export const STATUS_KEYS: Record<ItemStatus, string> = {
  available: 'status.available',
  'checked-out': 'status.checkedOut',
  'laundry-pending': 'status.laundryPending',
  'in-laundry': 'status.inLaundry',
  lost: 'status.lost',
  damaged: 'status.damaged',
  retired: 'status.retired',
};

@Component({
  selector: 'app-status-badge',
  imports: [TranslocoPipe],
  template: `<span class="badge" [class]="cls()">{{ key() | transloco }}</span>`,
})
export class StatusBadge {
  status = input.required<ItemStatus>();
  cls() {
    return CLASSES[this.status()];
  }
  key() {
    return STATUS_KEYS[this.status()];
  }
}
