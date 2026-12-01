import { Injectable, computed, signal } from '@angular/core';
import {
  ACTION_TRANSITIONS,
  ActionResult,
  ActionType,
  Coworker,
  FlowActionType,
  HistoryEntry,
  Material,
  MaterialColor,
  MaterialSize,
  MaterialType,
  RegisterCoworkerResult,
  RegisterResult,
  UpdateCoworkerResult,
  UpdateMaterialResult,
} from './models';
import coworkersMock from '../mocks/coworkers.json';
import materialsMock from '../mocks/materials.json';

const COWORKERS_MOCK: Coworker[] = coworkersMock;
const MATERIALS_MOCK = materialsMock as Material[];

// v8: materials track `laundryTimes` (incremented on each laundry-out).
const KEY = 'uniflow.data.v8';

const uid = (prefix: string) => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
};

interface Store {
  coworkers: Coworker[];
  materials: Material[];
  history: HistoryEntry[];
}

const daysAgo = (d: number, h = 9) => {
  const t = new Date();
  t.setDate(t.getDate() - d);
  t.setHours(h, 0, 0, 0);
  return t.toISOString();
};

function seed(): Store {
  const coworkers: Coworker[] = structuredClone(COWORKERS_MOCK);
  const materials: Material[] = structuredClone(MATERIALS_MOCK);
  const history: HistoryEntry[] = [];
  let n = 1;
  const add = (type: ActionType, materialId: string, at: string, coworkerId?: string) =>
    history.push({ id: `h${n++}`, at, type, materialId, coworkerId });
  materials.forEach((m) => add('registry', m.id, m.registeredAt));

  const set = (id: string, status: Material['status'], holderId?: string) => {
    const m = materials.find((x) => x.id === id)!;
    m.status = status;
    m.holderId = holderId;
  };
  add('checkout', 'MAT-0001', daysAgo(6), 'c1');
  add('checkin', 'MAT-0001', daysAgo(5), 'c1');
  add('laundry-in', 'MAT-0001', daysAgo(5, 15));
  add('laundry-out', 'MAT-0001', daysAgo(3));
  add('checkout', 'MAT-0003', daysAgo(4), 'c2');
  set('MAT-0003', 'checked-out', 'c2');
  add('checkout', 'MAT-0004', daysAgo(3), 'c3');
  add('checkin', 'MAT-0004', daysAgo(2), 'c3');
  add('laundry-in', 'MAT-0004', daysAgo(2, 14));
  set('MAT-0004', 'in-laundry');
  add('checkout', 'MAT-0007', daysAgo(1), 'c5');
  set('MAT-0007', 'checked-out', 'c5');
  add('checkout', 'MAT-0002', daysAgo(2), 'c4');
  add('checkin', 'MAT-0002', daysAgo(1, 16), 'c4');
  set('MAT-0002', 'laundry-pending');
  add('damaged', 'MAT-0012', daysAgo(2, 11));
  set('MAT-0012', 'damaged');
  add('checkout', 'MAT-0020', daysAgo(5), 'c6');
  add('lost', 'MAT-0020', daysAgo(4), 'c6');
  set('MAT-0020', 'lost');
  add('retired', 'MAT-0010', daysAgo(7));
  set('MAT-0010', 'retired');
  history.sort((a, b) => a.at.localeCompare(b.at));
  return { coworkers, materials, history };
}

/** All data lives in the browser (localStorage). No backend in this first version. */
@Injectable({ providedIn: 'root' })
export class DataService {
  private store = signal<Store>(this.load());

  readonly coworkers = computed(() => this.store().coworkers);
  readonly materials = computed(() =>
    [...this.store().materials].sort((a, b) => b.registeredAt.localeCompare(a.registeredAt)),
  );
  readonly history = computed(() =>
    [...this.store().history].sort((a, b) => b.at.localeCompare(a.at)),
  );

  readonly counts = computed(() => {
    const m = this.materials();
    return {
      total: m.length,
      available: m.filter((x) => x.status === 'available').length,
      checkedOut: m.filter((x) => x.status === 'checked-out').length,
      laundryPending: m.filter((x) => x.status === 'laundry-pending').length,
      inLaundry: m.filter((x) => x.status === 'in-laundry').length,
      lost: m.filter((x) => x.status === 'lost').length,
      damaged: m.filter((x) => x.status === 'damaged').length,
      retired: m.filter((x) => x.status === 'retired').length,
    };
  });

  coworkerById(id?: string) {
    return this.coworkers().find((c) => c.id === id);
  }
  materialById(id?: string) {
    return this.materials().find((m) => m.id === id);
  }
  findMaterial(barcode: string) {
    const b = barcode.trim().toLowerCase();
    return this.materials().find((m) => m.barcode.toLowerCase() === b);
  }
  findCoworker(registrationNumber: string) {
    const b = registrationNumber.trim().toLowerCase();
    return this.coworkers().find((c) => c.registrationNumber.toLowerCase() === b);
  }

  /** Label rules are TBD: this is the single place to change how barcodes are generated. */
  private nextBarcode(prefix: string, existing: string[]) {
    const existingSet = new Set(existing.map((b) => b.trim().toLowerCase()));
    let n = existing.length + 1;
    let code = '';
    do {
      code = `${prefix}-${String(n++).padStart(4, '0')}`;
    } while (existingSet.has(code.toLowerCase()));
    return code;
  }

  /** True if the code is already used by any material or co-worker (case-insensitive), excluding optional IDs. */
  barcodeInUse(barcode: string, excludeMaterialId?: string, excludeCoworkerId?: string) {
    const material = this.findMaterial(barcode);
    const materialConflict = !!material && material.id !== excludeMaterialId;
    const coworker = this.findCoworker(barcode);
    const coworkerConflict = !!coworker && coworker.id !== excludeCoworkerId;
    return materialConflict || coworkerConflict;
  }

  /** Registers a new item. The barcode is scanned or typed by the user and must be unique. */
  registerMaterial(
    type: MaterialType,
    barcode: string,
    size: MaterialSize = MaterialSize.ONE_SIZE,
    color: MaterialColor = MaterialColor.DEFAULT,
    value?: number,
  ): RegisterResult {
    const code = barcode.trim();
    if (!code) return { ok: false, error: 'barcodeRequired' };
    if (this.barcodeInUse(code)) return { ok: false, error: 'barcodeDuplicate' };
    const s = this.store();
    const material: Material = {
      id: uid('m'),
      type,
      size,
      color,
      ...(value !== undefined && !Number.isNaN(value) ? { value } : {}),
      laundryTimes: 0,
      barcode: code,
      registeredAt: new Date().toISOString(),
      status: 'available',
    };
    const entry: HistoryEntry = {
      id: uid('h'),
      at: material.registeredAt,
      type: 'registry',
      materialId: material.id,
    };
    this.commit({ ...s, materials: [...s.materials, material], history: [...s.history, entry] });
    return { ok: true, material };
  }

  /** Updates an available material's fields. Barcode must remain unique across all other items and co-workers. */
  updateMaterial(
    id: string,
    changes: {
      type: MaterialType;
      size: MaterialSize;
      color: MaterialColor;
      barcode: string;
      value?: number;
    },
  ): UpdateMaterialResult {
    const s = this.store();
    const existing = s.materials.find((m) => m.id === id);
    if (!existing) return { ok: false, error: 'notFound' };
    if (existing.status !== 'available') return { ok: false, error: 'notAvailable' };

    const code = changes.barcode.trim();
    if (!code) return { ok: false, error: 'barcodeRequired' };
    if (this.barcodeInUse(code, id)) return { ok: false, error: 'barcodeDuplicate' };

    const hasValue = changes.value !== undefined && !Number.isNaN(changes.value);
    const updated: Material = {
      ...existing,
      type: changes.type,
      size: changes.size,
      color: changes.color,
      barcode: code,
    };
    if (hasValue) {
      updated.value = changes.value;
    } else {
      delete updated.value;
    }

    this.commit({
      ...s,
      materials: s.materials.map((m) => (m.id === id ? updated : m)),
    });
    return { ok: true, material: updated };
  }

  /** Registers a new co-worker. Registration number can be typed or scanned and must be unique. */
  registerCoworker(name: string, registrationNumber?: string): RegisterCoworkerResult {
    const cleanName = name.trim();
    if (!cleanName) return { ok: false, error: 'nameRequired' };
    const s = this.store();
    let regNum: string;
    if (registrationNumber !== undefined) {
      regNum = registrationNumber.trim();
      if (!regNum) return { ok: false, error: 'registrationNumberRequired' };
      if (this.barcodeInUse(regNum)) return { ok: false, error: 'registrationNumberDuplicate' };
    } else {
      const allCodes = [
        ...s.coworkers.map((c) => c.registrationNumber),
        ...s.materials.map((m) => m.barcode),
      ];
      regNum = this.nextBarcode('EMP', allCodes);
    }
    const coworker: Coworker = {
      id: uid('c'),
      name: cleanName,
      registrationNumber: regNum,
      registeredAt: new Date().toISOString(),
    };
    this.commit({ ...s, coworkers: [...s.coworkers, coworker] });
    return { ok: true, coworker };
  }

  /** Updates a co-worker's name and registration number (preserving registeredAt). */
  updateCoworker(
    id: string,
    changes: { name: string; registrationNumber: string },
  ): UpdateCoworkerResult {
    const s = this.store();
    const existing = s.coworkers.find((c) => c.id === id);
    if (!existing) return { ok: false, error: 'notFound' };

    const name = changes.name.trim();
    if (!name) return { ok: false, error: 'nameRequired' };

    const registrationNumber = changes.registrationNumber.trim();
    if (!registrationNumber) return { ok: false, error: 'registrationNumberRequired' };
    if (this.barcodeInUse(registrationNumber, undefined, id)) {
      return { ok: false, error: 'registrationNumberDuplicate' };
    }

    const updated: Coworker = {
      ...existing,
      name,
      registrationNumber,
    };

    this.commit({
      ...s,
      coworkers: s.coworkers.map((c) => (c.id === id ? updated : c)),
    });
    return { ok: true, coworker: updated };
  }

  perform(type: FlowActionType, materialBarcode: string, coworkerId?: string): ActionResult {
    const s = this.store();
    const found = this.findMaterial(materialBarcode);
    if (!found) return { ok: false, error: 'notRegisteredCode' };

    const rule = ACTION_TRANSITIONS[type];
    if (!rule.from.includes(found.status)) return { ok: false, error: 'invalidState' };

    let coworker: Coworker | undefined;
    if (type === 'checkout') {
      coworker = this.coworkerById(coworkerId);
      if (!coworker) return { ok: false, error: 'coworkerRequired' };
    } else if (found.status === 'checked-out') {
      // Leaving the checked-out state: record who held it, and clear the holder.
      coworker = this.coworkerById(found.holderId);
    }
    const next: Material = {
      ...found,
      status: rule.to,
      holderId: type === 'checkout' ? coworker?.id : undefined,
      laundryTimes: type === 'laundry-out' ? (found.laundryTimes ?? 0) + 1 : found.laundryTimes,
    };
    const entry: HistoryEntry = {
      id: uid('h'),
      at: new Date().toISOString(),
      type,
      materialId: found.id,
      coworkerId: coworker?.id,
    };
    this.commit({
      ...s,
      materials: s.materials.map((m) => (m.id === next.id ? next : m)),
      history: [...s.history, entry],
    });
    return { ok: true, material: next, coworker };
  }

  resetDemo() {
    this.commit(seed());
  }

  private commit(next: Store) {
    this.store.set(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
  }

  private load(): Store {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        return JSON.parse(raw) as Store;
      }
    } catch {}
    return seed();
  }
}
