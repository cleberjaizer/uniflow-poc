import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AuthService } from '../../core/auth.service';
import { CoworkerFieldsService } from '../../core/coworker-fields.service';
import { DataService } from '../../core/data.service';
import { LangService } from '../../core/lang.service';
import { MaterialFieldsService } from '../../core/material-fields.service';
import {
  DEFAULT_BRANCH_STORE_ID,
  Material,
  MaterialColor,
  MaterialSize,
  MaterialType,
} from '../../core/models';
import { BarcodeInput } from '../../shared/barcode-input';
import { StatusBadge } from '../../shared/status-badge';

@Component({
  selector: 'app-materials',
  imports: [CurrencyPipe, DatePipe, FormsModule, TranslocoPipe, StatusBadge, BarcodeInput],
  templateUrl: './materials.html',
})
export class Materials {
  auth = inject(AuthService);
  lang = inject(LangService);
  fields = inject(MaterialFieldsService);
  branchFields = inject(CoworkerFieldsService);
  private data = inject(DataService);
  branches = this.data.branchStores;
  private transloco = inject(TranslocoService);
  private activeLang = toSignal(this.transloco.langChanges$);
  scanner = viewChild<BarcodeInput>('addScanner');
  editScanner = viewChild<BarcodeInput>('editScanner');
  adding = signal(false);
  /** Type/size/color/value/branch section; auto-collapses while the camera is on. */
  detailsOpen = signal(true);
  cameraOn = signal(false);
  types = Object.values(MaterialType);
  sizes = Object.values(MaterialSize);
  colors = Object.values(MaterialColor);
  search = signal('');
  branchFilter = signal<string>('all');
  type = signal<MaterialType | ''>('');
  size = signal<MaterialSize>(MaterialSize.ONE_SIZE);
  color = signal<MaterialColor>(MaterialColor.DEFAULT);
  value = signal<number | string | null>(null);
  branchStoreId = signal(DEFAULT_BRANCH_STORE_ID);
  barcode = signal('');
  saved = signal('');

  editingId = signal<string | null>(null);
  selectedId = signal<string | null>(null);
  editType = signal<MaterialType>(MaterialType.LAB_COAT);
  editSize = signal<MaterialSize>(MaterialSize.ONE_SIZE);
  editColor = signal<MaterialColor>(MaterialColor.DEFAULT);
  editValue = signal<number | string | null>(null);
  editBranchStoreId = signal(DEFAULT_BRANCH_STORE_ID);
  editBarcode = signal('');

  private branchOk(id: string) {
    return !this.branchFields.showBranchStore() || !!this.data.branchStoreById(id);
  }

  selectedBranchName = computed(() => this.data.branchStoreById(this.branchStoreId())?.name ?? '');

  duplicate = computed(() => !!this.barcode() && this.data.barcodeInUse(this.barcode()));
  valueInvalid = computed(() => {
    const n = this.parseValue(this.value());
    return n !== undefined && n < 0;
  });
  canSave = computed(
    () =>
      this.auth.isAdmin() &&
      !!this.type() &&
      !!this.barcode() &&
      !this.duplicate() &&
      !this.valueInvalid() &&
      this.branchOk(this.branchStoreId()),
  );

  editDuplicate = computed(() => {
    const id = this.editingId();
    const code = this.editBarcode().trim();
    return !!id && !!code && this.data.barcodeInUse(code, id);
  });
  editValueInvalid = computed(() => {
    const n = this.parseValue(this.editValue());
    return n !== undefined && n < 0;
  });
  canSaveEdit = computed(
    () =>
      this.auth.isAdmin() &&
      !!this.editingId() &&
      !!this.editType() &&
      !!this.editBarcode().trim() &&
      !this.editDuplicate() &&
      !this.editValueInvalid() &&
      this.branchOk(this.editBranchStoreId()),
  );

  gridTemplate = computed(() => {
    const cols = ['minmax(0,2fr)', 'minmax(0,2fr)'];
    if (this.branchFields.showBranchStore()) cols.push('minmax(0,1.6fr)');
    if (this.fields.showSize()) cols.push('minmax(0,1fr)');
    if (this.fields.showColor()) cols.push('minmax(0,1fr)');
    if (this.fields.showValue()) cols.push('minmax(0,1fr)');
    cols.push('minmax(0,1.6fr)', 'minmax(0,1.4fr)', 'minmax(0,1.5fr)');
    if (this.auth.isAdmin()) cols.push('2.5rem');
    return cols.join(' ');
  });

  rows = computed(() => {
    this.activeLang(); // re-run the search when the language changes
    const q = this.search().trim().toLowerCase();
    const bf = this.branchFields.showBranchStore() ? this.branchFilter() : 'all';
    return this.data
      .materials()
      .filter((m) => bf === 'all' || m.branchStoreId === bf)
      .map((m) => ({
        ...m,
        branchName: this.data.branchStoreById(m.branchStoreId)?.name ?? '',
        holder: this.data.coworkerById(m.holderId)?.name ?? '',
      }))
      .filter((m) => {
        const label = this.transloco.translate(`materialType.${m.type}`);
        const sizeLabel = this.transloco.translate(`materialSize.${m.size}`);
        const colorLabel = this.transloco.translate(`materialColor.${m.color}`);
        return (
          !q ||
          `${label} ${sizeLabel} ${colorLabel} ${m.branchName} ${m.barcode} ${m.holder}`
            .toLowerCase()
            .includes(q)
        );
      })
      .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt));
  });

  toggle() {
    this.cancelEdit();
    this.selectedId.set(null);
    this.adding.update((v) => !v);
    this.resetForm();
  }

  selectRow(m: Material) {
    if (!this.auth.isAdmin() || m.status !== 'available') return;
    this.selectedId.update((cur) => (cur === m.id ? null : m.id));
  }

  resetForm() {
    this.scanner()?.stop();
    this.cameraOn.set(false);
    this.detailsOpen.set(true);
    this.type.set('');
    this.size.set(MaterialSize.ONE_SIZE);
    this.color.set(MaterialColor.DEFAULT);
    this.value.set(null);
    this.branchStoreId.set(DEFAULT_BRANCH_STORE_ID);
    this.barcode.set('');
    this.saved.set('');
  }

  onCameraActive(active: boolean) {
    this.cameraOn.set(active);
    this.detailsOpen.set(!active);
  }

  setBarcode(code: string) {
    if (this.saved()) return;
    this.barcode.set(code.trim());
    // Stop the camera only when the barcode is usable; on a duplicate keep scanning.
    if (this.barcode() && !this.duplicate()) this.scanner()?.stop();
  }

  save() {
    const type = this.type();
    if (!this.canSave() || !type) return;
    const res = this.data.registerMaterial(
      type,
      this.barcode(),
      this.fields.showSize() ? this.size() : MaterialSize.ONE_SIZE,
      this.fields.showColor() ? this.color() : MaterialColor.DEFAULT,
      this.fields.showValue() ? this.parseValue(this.value()) : undefined,
      this.branchFields.showBranchStore() ? this.branchStoreId() : DEFAULT_BRANCH_STORE_ID,
    );
    if (!res.ok) return; // duplicate/empty are already blocked by canSave()
    this.scanner()?.stop();
    this.saved.set(
      `${this.transloco.translate(`materialType.${res.material.type}`)} (${res.material.barcode})`,
    );
    this.barcode.set('');
  }

  startEdit(m: Material) {
    if (!this.auth.isAdmin() || m.status !== 'available') return;
    this.selectedId.set(null);
    if (this.adding()) {
      this.adding.set(false);
      this.resetForm();
    }
    this.editScanner()?.stop();
    this.editingId.set(m.id);
    this.editType.set(m.type);
    this.editSize.set(m.size);
    this.editColor.set(m.color);
    this.editValue.set(m.value ?? null);
    this.editBranchStoreId.set(
      this.data.branchStoreById(m.branchStoreId) ? m.branchStoreId : DEFAULT_BRANCH_STORE_ID,
    );
    this.editBarcode.set(m.barcode);
  }

  cancelEdit() {
    this.editScanner()?.stop();
    this.editingId.set(null);
  }

  setEditBarcode(code: string) {
    this.editBarcode.set(code.trim());
    if (this.editBarcode() && !this.editDuplicate()) this.editScanner()?.stop();
  }

  saveEdit() {
    const id = this.editingId();
    if (!this.canSaveEdit() || !id) return;
    const res = this.data.updateMaterial(id, {
      type: this.editType(),
      size: this.editSize(),
      color: this.editColor(),
      barcode: this.editBarcode(),
      value: this.parseValue(this.editValue()),
      branchStoreId: this.branchFields.showBranchStore() ? this.editBranchStoreId() : undefined,
    });
    if (!res.ok) return;
    this.cancelEdit();
  }

  private parseValue(raw: number | string | null | undefined): number | undefined {
    if (raw === null || raw === undefined || raw === '') return undefined;
    const n = Number(raw);
    return Number.isNaN(n) ? undefined : n;
  }
}
