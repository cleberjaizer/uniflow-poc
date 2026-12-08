import { TestBed } from '@angular/core/testing';
import { DataService } from './data.service';
import { DEFAULT_BRANCH_STORE_ID, MaterialColor, MaterialSize, MaterialType } from './models';

describe('DataService', () => {
  let service: DataService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [DataService],
    });
    service = TestBed.inject(DataService);
  });

  it('should initialize with seed data when localStorage is empty', () => {
    expect(service.coworkers().length).toBeGreaterThan(0);
    expect(service.materials().length).toBeGreaterThan(0);
    expect(service.history().length).toBeGreaterThan(0);
  });

  it('should calculate counts correctly', () => {
    const counts = service.counts();
    expect(counts.total).toBe(service.materials().length);
    expect(
      counts.available +
        counts.checkedOut +
        counts.laundryPending +
        counts.inLaundry +
        counts.lost +
        counts.damaged +
        counts.retired,
    ).toBe(counts.total);
  });

  it('should register a new material with unique barcode and default size/color', () => {
    const res = service.registerMaterial(MaterialType.HARD_HAT, 'MAT-9999');
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.material.type).toBe(MaterialType.HARD_HAT);
      expect(res.material.size).toBe(MaterialSize.ONE_SIZE);
      expect(res.material.color).toBe(MaterialColor.DEFAULT);
      expect(res.material.value).toBeUndefined();
      expect(res.material.laundryTimes).toBe(0);
      expect(res.material.branchStoreId).toBe(DEFAULT_BRANCH_STORE_ID);
      expect(res.material.barcode).toBe('MAT-9999');
      expect(res.material.status).toBe('available');
      expect(service.findMaterial('mat-9999')).toBeDefined();
    }
  });

  it('should register a new material with optional value', () => {
    const res = service.registerMaterial(
      MaterialType.LAB_COAT,
      'MAT-8888',
      MaterialSize.L,
      MaterialColor.WHITE,
      45,
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.material.value).toBe(45);
    }
  });

  it('should reject material registration with duplicate or empty barcode', () => {
    const emptyRes = service.registerMaterial(MaterialType.LAB_COAT, '   ');
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) {
      expect(emptyRes.error).toBe('barcodeRequired');
    }

    const first = service.materials()[0];
    const dupRes = service.registerMaterial(
      MaterialType.LAB_COAT,
      first.barcode.toLowerCase(),
      MaterialSize.M,
      MaterialColor.WHITE,
    );
    expect(dupRes.ok).toBe(false);
    if (!dupRes.ok) {
      expect(dupRes.error).toBe('barcodeDuplicate');
    }
  });

  it('should seed coworkers with 13-digit registration numbers', () => {
    for (const c of service.coworkers()) {
      expect(c.registrationNumber).toMatch(/^\d{13}$/);
    }
  });

  it('should seed branch stores and link co-workers to them', () => {
    const stores = service.branchStores();
    expect(stores.length).toBeGreaterThanOrEqual(4);
    expect(service.branchStoreById(DEFAULT_BRANCH_STORE_ID)).toBeDefined();
    for (const s of stores) {
      expect(s.name.trim().length).toBeGreaterThan(0);
      expect(s.internalId).toMatch(/^\d{6}$/);
      expect(s.registryId).toMatch(/^\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}$/);
      expect(s.registeredAt).toBeTruthy();
    }

    const coworkers = service.coworkers();
    expect(coworkers.length).toBe(16);
    // The original six use the main branch store (000000); the 10 new ones belong to other branches.
    expect(coworkers.slice(0, 6).every((c) => c.branchStoreId === DEFAULT_BRANCH_STORE_ID)).toBe(
      true,
    );
    for (const c of coworkers) {
      expect(service.branchStoreById(c.branchStoreId)).toBeDefined();
    }

    // All seeded materials belong to the main branch store (000000).
    expect(service.materials().every((m) => m.branchStoreId === DEFAULT_BRANCH_STORE_ID)).toBe(
      true,
    );
  });

  it('should register and update material branchStoreId', () => {
    const res = service.registerMaterial(
      MaterialType.HARD_HAT,
      'MAT-BR-1',
      MaterialSize.ONE_SIZE,
      MaterialColor.YELLOW,
      30,
      '000002',
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.material.branchStoreId).toBe('000002');
      const moved = service.updateMaterial(res.material.id, {
        type: res.material.type,
        size: res.material.size,
        color: res.material.color,
        barcode: res.material.barcode,
        branchStoreId: '000003',
      });
      expect(moved.ok && moved.material.branchStoreId).toBe('000003');

      const kept = service.updateMaterial(res.material.id, {
        type: res.material.type,
        size: res.material.size,
        color: res.material.color,
        barcode: res.material.barcode,
      });
      expect(kept.ok && kept.material.branchStoreId).toBe('000003');
    }

    const bad = service.registerMaterial(
      MaterialType.LAB_COAT,
      'MAT-BR-BAD',
      MaterialSize.M,
      MaterialColor.WHITE,
      undefined,
      '999999',
    );
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toBe('branchStoreNotFound');
  });

  it('should register and update branch stores', () => {
    const created = service.registerBranchStore('Branch store 4', '11.222.333/0004-24');
    expect(created.ok).toBe(true);
    if (created.ok) {
      expect(created.branchStore.internalId).toBe('000004');
      expect(created.branchStore.name).toBe('Branch store 4');
      expect(created.branchStore.registryId).toBe('11.222.333/0004-24');
      expect(service.branchStoreById('000004')).toBeDefined();

      const updated = service.updateBranchStore('000004', {
        name: 'Branch store 4 - Downtown',
        registryId: '99.888.777/0004-00',
      });
      expect(updated.ok).toBe(true);
      if (updated.ok) {
        expect(updated.branchStore.name).toBe('Branch store 4 - Downtown');
        expect(updated.branchStore.registryId).toBe('99.888.777/0004-00');
        expect(updated.branchStore.registeredAt).toBe(created.branchStore.registeredAt);
      }
    }

    const emptyName = service.registerBranchStore('   ', '11.222.333/0005-05');
    expect(emptyName.ok).toBe(false);
    if (!emptyName.ok) expect(emptyName.error).toBe('nameRequired');

    const emptyReg = service.registerBranchStore('Store 5', '   ');
    expect(emptyReg.ok).toBe(false);
    if (!emptyReg.ok) expect(emptyReg.error).toBe('registryIdRequired');

    const missing = service.updateBranchStore('999999', {
      name: 'Nope',
      registryId: '00.000.000/0000-00',
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.error).toBe('notFound');
  });

  it('should register coworker with the default branch unless one is given', () => {
    const def = service.registerCoworker('No Branch', '7891000000700');
    expect(def.ok && def.coworker.branchStoreId).toBe(DEFAULT_BRANCH_STORE_ID);

    const withBranch = service.registerCoworker('With Branch', '7891000000717', '000002');
    expect(withBranch.ok && withBranch.coworker.branchStoreId).toBe('000002');

    const unknown = service.registerCoworker('Bad Branch', '7891000000724', '999999');
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.error).toBe('branchStoreNotFound');
  });

  it('should change a coworker branch and keep it when none is given', () => {
    const first = service.coworkers()[0];
    const moved = service.updateCoworker(first.id, {
      name: first.name,
      registrationNumber: first.registrationNumber,
      branchStoreId: '000003',
    });
    expect(moved.ok && moved.coworker.branchStoreId).toBe('000003');

    const kept = service.updateCoworker(first.id, {
      name: 'Renamed',
      registrationNumber: first.registrationNumber,
    });
    expect(kept.ok && kept.coworker.branchStoreId).toBe('000003');

    const bad = service.updateCoworker(first.id, {
      name: first.name,
      registrationNumber: first.registrationNumber,
      branchStoreId: '999999',
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toBe('branchStoreNotFound');
  });

  it('should register coworker with scanned or typed registration number', () => {
    const initialCount = service.coworkers().length;
    const res = service.registerCoworker('Julia Silva', '7891000000991');
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.coworker.name).toBe('Julia Silva');
      expect(res.coworker.registrationNumber).toBe('7891000000991');
      expect(service.coworkers().length).toBe(initialCount + 1);
      expect(service.findCoworker('7891000000991')).toBeDefined();
    }

    const dupRes = service.registerCoworker('Duplicate Person', '7891000000991');
    expect(dupRes.ok).toBe(false);
    if (!dupRes.ok) {
      expect(dupRes.error).toBe('registrationNumberDuplicate');
    }

    const emptyRes = service.registerCoworker('Empty Reg', '   ');
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) {
      expect(emptyRes.error).toBe('registrationNumberRequired');
    }
  });

  it('should register coworker with auto-generated non-colliding code when omitted', () => {
    const initialCount = service.coworkers().length;
    const res = service.registerCoworker('Lucas Rocha');
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.coworker.name).toBe('Lucas Rocha');
      expect(res.coworker.registrationNumber).toMatch(/^EMP-\d{4}$/);
      expect(service.coworkers().length).toBe(initialCount + 1);
      expect(service.findCoworker(res.coworker.registrationNumber)).toBeDefined();
    }
  });

  it('should perform checkout flow for available material', () => {
    const available = service.materials().find((m) => m.status === 'available');
    expect(available).toBeDefined();
    const coworker = service.coworkers()[0];

    const result = service.perform('checkout', available!.barcode, coworker.id);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.material.status).toBe('checked-out');
      expect(result.material.holderId).toBe(coworker.id);
    }
  });

  it('should fail checkout if material is not available or coworker is missing', () => {
    const checkedOut = service.materials().find((m) => m.status === 'checked-out');
    expect(checkedOut).toBeDefined();

    const coworker = service.coworkers()[0];
    const stateErr = service.perform('checkout', checkedOut!.barcode, coworker.id);
    expect(stateErr.ok).toBe(false);
    if (!stateErr.ok) {
      expect(stateErr.error).toBe('invalidState');
    }

    const available = service.materials().find((m) => m.status === 'available')!;
    const cwErr = service.perform('checkout', available.barcode);
    expect(cwErr.ok).toBe(false);
    if (!cwErr.ok) {
      expect(cwErr.error).toBe('coworkerRequired');
    }
  });

  it('should send a returned item to laundry-pending, never straight to available', () => {
    const checkedOut = service.materials().find((m) => m.status === 'checked-out')!;
    const result = service.perform('checkin', checkedOut.barcode);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.material.status).toBe('laundry-pending');
      expect(result.material.holderId).toBeUndefined();
      expect(result.coworker?.id).toBe(checkedOut.holderId);
    }
  });

  it('should complete the laundry cycle: checkin -> laundry-in -> laundry-out', () => {
    const checkedOut = service.materials().find((m) => m.status === 'checked-out')!;
    expect(service.perform('checkin', checkedOut.barcode).ok).toBe(true);
    expect(service.perform('laundry-out', checkedOut.barcode).ok).toBe(false); // not in laundry yet

    const inRes = service.perform('laundry-in', checkedOut.barcode);
    expect(inRes.ok && inRes.material.status).toBe('in-laundry');
    const outRes = service.perform('laundry-out', checkedOut.barcode);
    expect(outRes.ok && outRes.material.status).toBe('available');
  });

  it('should allow laundry-in directly from checked-out and clear the holder', () => {
    const checkedOut = service.materials().find((m) => m.status === 'checked-out')!;
    const res = service.perform('laundry-in', checkedOut.barcode);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.material.status).toBe('in-laundry');
      expect(res.material.holderId).toBeUndefined();
      expect(res.coworker?.id).toBe(checkedOut.holderId);
    }
  });

  it('should not make a laundry-pending item available without laundry', () => {
    const pending = service.materials().find((m) => m.status === 'laundry-pending')!;
    expect(pending).toBeDefined();
    const checkout = service.perform('checkout', pending.barcode, service.coworkers()[0].id);
    expect(checkout.ok).toBe(false);
    const checkin = service.perform('checkin', pending.barcode);
    expect(checkin.ok).toBe(false);
  });

  it('should mark items as lost or damaged and clear the holder', () => {
    const checkedOut = service.materials().find((m) => m.status === 'checked-out')!;
    const lost = service.perform('lost', checkedOut.barcode);
    expect(lost.ok).toBe(true);
    if (lost.ok) {
      expect(lost.material.status).toBe('lost');
      expect(lost.material.holderId).toBeUndefined();
      expect(lost.coworker?.id).toBe(checkedOut.holderId);
    }

    const available = service.materials().find((m) => m.status === 'available')!;
    const damaged = service.perform('damaged', available.barcode);
    expect(damaged.ok && damaged.material.status).toBe('damaged');
  });

  it('should retire items from allowed statuses and keep retired terminal', () => {
    const damaged = service.materials().find((m) => m.status === 'damaged')!;
    const retired = service.perform('retired', damaged.barcode);
    expect(retired.ok && retired.material.status).toBe('retired');

    for (const action of [
      'checkout',
      'checkin',
      'laundry-in',
      'laundry-out',
      'lost',
      'damaged',
      'retired',
    ] as const) {
      const res = service.perform(action, damaged.barcode, service.coworkers()[0].id);
      expect(res.ok).toBe(false);
    }

    // A checked-out item must be returned (or marked lost/damaged) before retirement.
    const checkedOut = service.materials().find((m) => m.status === 'checked-out')!;
    expect(service.perform('retired', checkedOut.barcode).ok).toBe(false);
  });

  it('should not allow lost or damaged items to return to circulation', () => {
    const lost = service.materials().find((m) => m.status === 'lost')!;
    const damaged = service.materials().find((m) => m.status === 'damaged')!;
    for (const item of [lost, damaged]) {
      expect(service.perform('checkout', item.barcode, service.coworkers()[0].id).ok).toBe(false);
      expect(service.perform('laundry-in', item.barcode).ok).toBe(false);
      expect(service.perform('laundry-out', item.barcode).ok).toBe(false);
    }
  });

  it('should count every status', () => {
    const c = service.counts();
    expect(c.laundryPending).toBeGreaterThan(0);
    expect(c.lost).toBeGreaterThan(0);
    expect(c.damaged).toBeGreaterThan(0);
    expect(c.retired).toBeGreaterThan(0);
  });

  it('should reject laundry-in for an available item', () => {
    const available = service.materials().find((m) => m.status === 'available')!;
    const res = service.perform('laundry-in', available.barcode);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toBe('invalidState');
    }
  });

  it('should transition between laundry-in and laundry-out from laundry-pending', () => {
    const pending = service.materials().find((m) => m.status === 'laundry-pending')!;
    const initialWashes = pending.laundryTimes;
    expect(initialWashes).toBeGreaterThanOrEqual(1);
    expect(initialWashes).toBeLessThanOrEqual(6);

    const inRes = service.perform('laundry-in', pending.barcode);
    expect(inRes.ok).toBe(true);
    if (inRes.ok) {
      expect(inRes.material.status).toBe('in-laundry');
      expect(inRes.material.laundryTimes).toBe(initialWashes);
    }

    const outRes = service.perform('laundry-out', pending.barcode);
    expect(outRes.ok).toBe(true);
    if (outRes.ok) {
      expect(outRes.material.status).toBe('available');
      expect(outRes.material.laundryTimes).toBe(initialWashes + 1);
    }
  });

  it('should update all fields of an available material', () => {
    const available = service.materials().find((m) => m.status === 'available')!;
    const res = service.updateMaterial(available.id, {
      type: MaterialType.COLD_JACKET,
      size: MaterialSize.XL,
      color: MaterialColor.RED,
      barcode: 'UPDATED-123',
      value: 75.5,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.material.id).toBe(available.id);
      expect(res.material.type).toBe(MaterialType.COLD_JACKET);
      expect(res.material.size).toBe(MaterialSize.XL);
      expect(res.material.color).toBe(MaterialColor.RED);
      expect(res.material.barcode).toBe('UPDATED-123');
      expect(res.material.value).toBe(75.5);
      expect(res.material.registeredAt).toBe(available.registeredAt);
    }

    // Keeping its own barcode (even with different case) and clearing optional value should succeed
    const clearRes = service.updateMaterial(available.id, {
      type: MaterialType.HARD_HAT,
      size: MaterialSize.ONE_SIZE,
      color: MaterialColor.DEFAULT,
      barcode: 'updated-123',
      value: undefined,
    });
    expect(clearRes.ok).toBe(true);
    if (clearRes.ok) {
      expect(clearRes.material.barcode).toBe('updated-123');
      expect(clearRes.material.value).toBeUndefined();
    }
  });

  it('should reject updating materials that are not available or do not exist', () => {
    const checkedOut = service.materials().find((m) => m.status === 'checked-out')!;
    const coRes = service.updateMaterial(checkedOut.id, {
      type: checkedOut.type,
      size: checkedOut.size,
      color: checkedOut.color,
      barcode: checkedOut.barcode,
      value: 50,
    });
    expect(coRes.ok).toBe(false);
    if (!coRes.ok) {
      expect(coRes.error).toBe('notAvailable');
    }

    const inLaundry = service.materials().find((m) => m.status === 'in-laundry')!;
    const laundryRes = service.updateMaterial(inLaundry.id, {
      type: inLaundry.type,
      size: inLaundry.size,
      color: inLaundry.color,
      barcode: inLaundry.barcode,
    });
    expect(laundryRes.ok).toBe(false);
    if (!laundryRes.ok) {
      expect(laundryRes.error).toBe('notAvailable');
    }

    const missingRes = service.updateMaterial('does-not-exist', {
      type: MaterialType.LAB_COAT,
      size: MaterialSize.M,
      color: MaterialColor.WHITE,
      barcode: 'NEW-0001',
    });
    expect(missingRes.ok).toBe(false);
    if (!missingRes.ok) {
      expect(missingRes.error).toBe('notFound');
    }
  });

  it('should reject updating a material with empty or colliding barcode', () => {
    const [first, second] = service.materials().filter((m) => m.status === 'available');
    const coworker = service.coworkers()[0];

    const emptyRes = service.updateMaterial(first.id, {
      type: first.type,
      size: first.size,
      color: first.color,
      barcode: '   ',
    });
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) {
      expect(emptyRes.error).toBe('barcodeRequired');
    }

    const dupMatRes = service.updateMaterial(first.id, {
      type: first.type,
      size: first.size,
      color: first.color,
      barcode: second.barcode.toLowerCase(),
    });
    expect(dupMatRes.ok).toBe(false);
    if (!dupMatRes.ok) {
      expect(dupMatRes.error).toBe('barcodeDuplicate');
    }

    const dupCwRes = service.updateMaterial(first.id, {
      type: first.type,
      size: first.size,
      color: first.color,
      barcode: coworker.registrationNumber.toLowerCase(),
    });
    expect(dupCwRes.ok).toBe(false);
    if (!dupCwRes.ok) {
      expect(dupCwRes.error).toBe('barcodeDuplicate');
    }
  });

  it('should update coworker name and registrationNumber while preserving registeredAt', () => {
    const first = service.coworkers()[0];
    const res = service.updateCoworker(first.id, {
      name: 'Ana Paula Souza',
      registrationNumber: '7891000000999',
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.coworker.id).toBe(first.id);
      expect(res.coworker.name).toBe('Ana Paula Souza');
      expect(res.coworker.registrationNumber).toBe('7891000000999');
      expect(res.coworker.registeredAt).toBe(first.registeredAt);
    }

    // Keeping own registrationNumber should succeed
    const sameCodeRes = service.updateCoworker(first.id, {
      name: 'Ana Souza Updated',
      registrationNumber: '7891000000999',
    });
    expect(sameCodeRes.ok).toBe(true);

    // Persists edits to seeded coworkers across reloads
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [DataService] });
    const reloaded = TestBed.inject(DataService);
    expect(reloaded.coworkerById(first.id)?.name).toBe('Ana Souza Updated');
    expect(reloaded.coworkerById(first.id)?.registrationNumber).toBe('7891000000999');
  });

  it('should reject invalid coworker updates', () => {
    const [first, second] = service.coworkers();
    const material = service.materials()[0];

    const missingRes = service.updateCoworker('no-such-id', {
      name: 'Someone',
      registrationNumber: '7891000000888',
    });
    expect(missingRes.ok).toBe(false);
    if (!missingRes.ok) expect(missingRes.error).toBe('notFound');

    const emptyName = service.updateCoworker(first.id, {
      name: '   ',
      registrationNumber: first.registrationNumber,
    });
    expect(emptyName.ok).toBe(false);
    if (!emptyName.ok) expect(emptyName.error).toBe('nameRequired');

    const emptyReg = service.updateCoworker(first.id, {
      name: first.name,
      registrationNumber: '   ',
    });
    expect(emptyReg.ok).toBe(false);
    if (!emptyReg.ok) expect(emptyReg.error).toBe('registrationNumberRequired');

    const dupCw = service.updateCoworker(first.id, {
      name: first.name,
      registrationNumber: second.registrationNumber,
    });
    expect(dupCw.ok).toBe(false);
    if (!dupCw.ok) expect(dupCw.error).toBe('registrationNumberDuplicate');

    const dupMat = service.updateCoworker(first.id, {
      name: first.name,
      registrationNumber: material.barcode,
    });
    expect(dupMat.ok).toBe(false);
    if (!dupMat.ok) expect(dupMat.error).toBe('registrationNumberDuplicate');
  });

  it('should restore seed state on resetDemo()', () => {
    service.registerCoworker('Temporary Coworker');
    service.resetDemo();
    expect(service.coworkers().some((c) => c.name === 'Temporary Coworker')).toBe(false);
  });
});
