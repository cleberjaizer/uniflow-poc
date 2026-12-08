import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../../core/auth.service';
import { CoworkerFieldsService } from '../../core/coworker-fields.service';
import { DataService } from '../../core/data.service';
import { LangService } from '../../core/lang.service';
import { ActionType, BranchStore, Coworker, DEFAULT_BRANCH_STORE_ID } from '../../core/models';
import { BarcodeInput } from '../../shared/barcode-input';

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

@Component({
  selector: 'app-coworkers',
  imports: [DatePipe, FormsModule, TranslocoPipe, BarcodeInput],
  templateUrl: './coworkers.html',
})
export class Coworkers {
  auth = inject(AuthService);
  lang = inject(LangService);
  fields = inject(CoworkerFieldsService);
  private data = inject(DataService);
  branches = this.data.branchStores;
  historyKeys = HISTORY_KEYS;

  // Branch store add/edit state
  addingBranch = signal(false);
  branchName = signal('');
  branchRegistryId = signal('');
  editingBranchId = signal<string | null>(null);
  selectedBranchId = signal<string | null>(null);
  editBranchName = signal('');
  editBranchRegistryId = signal('');

  canSaveBranch = computed(
    () => this.auth.isAdmin() && !!this.branchName().trim() && !!this.branchRegistryId().trim(),
  );
  canSaveBranchEdit = computed(
    () =>
      this.auth.isAdmin() &&
      !!this.editingBranchId() &&
      !!this.editBranchName().trim() &&
      !!this.editBranchRegistryId().trim(),
  );

  branchGridTemplate = computed(() => {
    const cols = ['minmax(0,3.5fr)', 'minmax(0,3fr)', 'minmax(0,2.5fr)', 'minmax(0,1.5fr)'];
    if (this.auth.isAdmin()) cols.push('2.5rem');
    return cols.join(' ');
  });

  branchRows = computed(() =>
    this.branches().map((b) => ({
      ...b,
      coworkersCount: this.data.coworkers().filter((c) => c.branchStoreId === b.internalId).length,
    })),
  );

  // Co-worker add/edit state
  scanner = viewChild<BarcodeInput>('addScanner');
  editScanner = viewChild<BarcodeInput>('editScanner');
  adding = signal(false);
  branchFilter = signal<string>('all');
  name = signal('');
  registrationNumber = signal('');
  branchStoreId = signal(DEFAULT_BRANCH_STORE_ID);

  editingId = signal<string | null>(null);
  selectedId = signal<string | null>(null);
  viewingId = signal<string | null>(null);
  editName = signal('');
  editRegistrationNumber = signal('');
  editBranchStoreId = signal(DEFAULT_BRANCH_STORE_ID);

  /** Needs a real branch when the feature is on; otherwise the default entry is used. */
  private branchOk(id: string) {
    return !this.fields.showBranchStore() || !!this.data.branchStoreById(id);
  }

  duplicate = computed(
    () => !!this.registrationNumber().trim() && this.data.barcodeInUse(this.registrationNumber()),
  );
  canSave = computed(
    () =>
      this.auth.isAdmin() &&
      !!this.name().trim() &&
      !!this.registrationNumber().trim() &&
      !this.duplicate() &&
      this.branchOk(this.branchStoreId()),
  );

  editDuplicate = computed(() => {
    const id = this.editingId();
    const code = this.editRegistrationNumber().trim();
    return !!id && !!code && this.data.barcodeInUse(code, undefined, id);
  });
  canSaveEdit = computed(
    () =>
      this.auth.isAdmin() &&
      !!this.editingId() &&
      !!this.editName().trim() &&
      !!this.editRegistrationNumber().trim() &&
      !this.editDuplicate() &&
      this.branchOk(this.editBranchStoreId()),
  );

  gridTemplate = computed(() => {
    const cols = ['minmax(0,4fr)', 'minmax(0,3fr)'];
    if (this.fields.showBranchStore()) cols.push('minmax(0,2fr)');
    cols.push('minmax(0,3fr)', 'minmax(0,2fr)');
    cols.push(this.auth.isAdmin() ? '4.5rem' : '2.5rem');
    return cols.join(' ');
  });

  viewedItems = computed(() => {
    const id = this.viewingId();
    if (!id) return [];
    const history = this.data.history();
    const now = Date.now();
    return this.data
      .materials()
      .filter((m) => m.holderId === id)
      .map((m) => {
        const last = history.find((h) => h.materialId === m.id);
        const lastAt = last?.at ?? m.registeredAt;
        const days = Math.max(0, Math.floor((now - new Date(lastAt).getTime()) / 86_400_000));
        return {
          id: m.id,
          type: m.type,
          barcode: m.barcode,
          lastAction: last?.type ?? ('checkout' as ActionType),
          lastAt,
          days,
        };
      });
  });

  rows = computed(() => {
    const bf = this.fields.showBranchStore() ? this.branchFilter() : 'all';
    return this.data
      .coworkers()
      .filter((c) => bf === 'all' || c.branchStoreId === bf)
      .map((c) => ({
        ...c,
        branchName: this.data.branchStoreById(c.branchStoreId)?.name ?? '',
        held: this.data.materials().filter((m) => m.holderId === c.id).length,
      }));
  });

  // Branch store actions
  toggleBranch() {
    this.cancelBranchEdit();
    this.selectedBranchId.set(null);
    this.addingBranch.update((v) => !v);
    this.branchName.set('');
    this.branchRegistryId.set('');
  }

  selectBranchRow(internalId: string) {
    if (!this.auth.isAdmin()) return;
    this.selectedBranchId.update((cur) => (cur === internalId ? null : internalId));
  }

  saveBranch() {
    if (!this.canSaveBranch()) return;
    const res = this.data.registerBranchStore(this.branchName(), this.branchRegistryId());
    if (!res.ok) return;
    this.branchName.set('');
    this.branchRegistryId.set('');
    this.addingBranch.set(false);
  }

  startBranchEdit(b: BranchStore) {
    if (!this.auth.isAdmin()) return;
    this.selectedBranchId.set(null);
    this.addingBranch.set(false);
    this.editingBranchId.set(b.internalId);
    this.editBranchName.set(b.name);
    this.editBranchRegistryId.set(b.registryId);
  }

  cancelBranchEdit() {
    this.editingBranchId.set(null);
  }

  saveBranchEdit() {
    const id = this.editingBranchId();
    if (!this.canSaveBranchEdit() || !id) return;
    const res = this.data.updateBranchStore(id, {
      name: this.editBranchName(),
      registryId: this.editBranchRegistryId(),
    });
    if (!res.ok) return;
    this.cancelBranchEdit();
  }

  // Co-worker actions
  private resetAddForm() {
    this.name.set('');
    this.registrationNumber.set('');
    this.branchStoreId.set(DEFAULT_BRANCH_STORE_ID);
  }

  toggle() {
    this.cancelEdit();
    this.selectedId.set(null);
    this.viewingId.set(null);
    this.scanner()?.stop();
    this.adding.update((v) => !v);
    this.resetAddForm();
  }

  selectRow(id: string, held: number) {
    if (!this.auth.isAdmin() && held === 0) return;
    this.selectedId.update((cur) => (cur === id ? null : id));
  }

  toggleView(id: string) {
    this.cancelEdit();
    this.viewingId.update((cur) => (cur === id ? null : id));
  }

  setRegistrationNumber(code: string) {
    this.registrationNumber.set(code.trim());
    if (this.registrationNumber() && !this.duplicate()) this.scanner()?.stop();
  }

  save() {
    if (!this.canSave()) return;
    const res = this.data.registerCoworker(
      this.name(),
      this.registrationNumber(),
      this.fields.showBranchStore() ? this.branchStoreId() : DEFAULT_BRANCH_STORE_ID,
    );
    if (!res.ok) return;
    this.scanner()?.stop();
    this.resetAddForm();
    this.adding.set(false);
  }

  startEdit(c: Coworker) {
    if (!this.auth.isAdmin()) return;
    this.selectedId.set(null);
    this.viewingId.set(null);
    if (this.adding()) {
      this.scanner()?.stop();
      this.adding.set(false);
      this.resetAddForm();
    }
    this.editScanner()?.stop();
    this.editingId.set(c.id);
    this.editName.set(c.name);
    this.editRegistrationNumber.set(c.registrationNumber);
    this.editBranchStoreId.set(
      this.data.branchStoreById(c.branchStoreId) ? c.branchStoreId : DEFAULT_BRANCH_STORE_ID,
    );
  }

  cancelEdit() {
    this.editScanner()?.stop();
    this.editingId.set(null);
  }

  setEditRegistrationNumber(code: string) {
    this.editRegistrationNumber.set(code.trim());
    if (this.editRegistrationNumber() && !this.editDuplicate()) this.editScanner()?.stop();
  }

  saveEdit() {
    const id = this.editingId();
    if (!this.canSaveEdit() || !id) return;
    const res = this.data.updateCoworker(id, {
      name: this.editName(),
      registrationNumber: this.editRegistrationNumber(),
      // When the feature is off, keep whatever branch the co-worker already has.
      branchStoreId: this.fields.showBranchStore() ? this.editBranchStoreId() : undefined,
    });
    if (!res.ok) return;
    this.cancelEdit();
  }
}
