import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../../core/auth.service';
import { DataService } from '../../core/data.service';
import { LangService } from '../../core/lang.service';
import { Coworker } from '../../core/models';
import { BarcodeInput } from '../../shared/barcode-input';

@Component({
  selector: 'app-coworkers',
  imports: [DatePipe, FormsModule, TranslocoPipe, BarcodeInput],
  templateUrl: './coworkers.html',
})
export class Coworkers {
  auth = inject(AuthService);
  lang = inject(LangService);
  private data = inject(DataService);
  scanner = viewChild<BarcodeInput>('addScanner');
  editScanner = viewChild<BarcodeInput>('editScanner');
  adding = signal(false);
  name = signal('');
  registrationNumber = signal('');

  editingId = signal<string | null>(null);
  editName = signal('');
  editRegistrationNumber = signal('');

  duplicate = computed(
    () => !!this.registrationNumber().trim() && this.data.barcodeInUse(this.registrationNumber()),
  );
  canSave = computed(
    () =>
      this.auth.isAdmin() &&
      !!this.name().trim() &&
      !!this.registrationNumber().trim() &&
      !this.duplicate(),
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
      !this.editDuplicate(),
  );

  rows = computed(() =>
    this.data.coworkers().map((c) => ({
      ...c,
      held: this.data.materials().filter((m) => m.holderId === c.id).length,
    })),
  );

  toggle() {
    this.cancelEdit();
    this.scanner()?.stop();
    this.adding.update((v) => !v);
    this.name.set('');
    this.registrationNumber.set('');
  }

  setRegistrationNumber(code: string) {
    this.registrationNumber.set(code.trim());
    if (this.registrationNumber() && !this.duplicate()) this.scanner()?.stop();
  }

  save() {
    if (!this.canSave()) return;
    const res = this.data.registerCoworker(this.name(), this.registrationNumber());
    if (!res.ok) return;
    this.scanner()?.stop();
    this.name.set('');
    this.registrationNumber.set('');
    this.adding.set(false);
  }

  startEdit(c: Coworker) {
    if (!this.auth.isAdmin()) return;
    if (this.adding()) {
      this.scanner()?.stop();
      this.adding.set(false);
      this.name.set('');
      this.registrationNumber.set('');
    }
    this.editScanner()?.stop();
    this.editingId.set(c.id);
    this.editName.set(c.name);
    this.editRegistrationNumber.set(c.registrationNumber);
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
    });
    if (!res.ok) return;
    this.cancelEdit();
  }
}
