import usersMock from '../mocks/users.json';

export type ItemStatus =
  | 'available'
  | 'checked-out'
  | 'laundry-pending'
  | 'in-laundry'
  | 'lost'
  | 'damaged'
  | 'retired';
export type ActionType =
  | 'registry'
  | 'checkout'
  | 'checkin'
  | 'laundry-in'
  | 'laundry-out'
  | 'lost'
  | 'damaged'
  | 'retired';

/** Actions that can be scanned (everything except the initial registry). */
export type FlowActionType = Exclude<ActionType, 'registry'>;

const ACTIVE: ItemStatus[] = ['available', 'checked-out', 'laundry-pending', 'in-laundry'];

/**
 * Single source of truth for the item lifecycle: which statuses each action accepts and
 * the status it produces. `checkin` sends the item to `laundry-pending` (never straight to available).
 */
export const ACTION_TRANSITIONS: Record<FlowActionType, { from: ItemStatus[]; to: ItemStatus }> = {
  checkout: { from: ['available'], to: 'checked-out' },
  checkin: { from: ['checked-out'], to: 'laundry-pending' },
  'laundry-in': { from: ['checked-out', 'laundry-pending'], to: 'in-laundry' },
  'laundry-out': { from: ['in-laundry'], to: 'available' },
  lost: { from: ACTIVE, to: 'lost' },
  damaged: { from: ACTIVE, to: 'damaged' },
  retired: { from: ['available', 'laundry-pending', 'in-laundry', 'lost', 'damaged'], to: 'retired' },
};

export enum MaterialType {
  LAB_COAT = 'LAB_COAT',
  SAFETY_VEST = 'SAFETY_VEST',
  WORK_APRON = 'WORK_APRON',
  COLD_JACKET = 'COLD_JACKET',
  HARD_HAT = 'HARD_HAT',
  SAFETY_GLASSES = 'SAFETY_GLASSES',
  STEEL_TOE_BOOTS = 'STEEL_TOE_BOOTS',
  BATH_TOWEL = 'BATH_TOWEL',
  HAND_TOWEL = 'HAND_TOWEL',
  CLEANING_CLOTH = 'CLEANING_CLOTH',
}

export enum MaterialSize {
  ONE_SIZE = 'ONE_SIZE',
  S = 'S',
  M = 'M',
  L = 'L',
  XL = 'XL',
}

export enum MaterialColor {
  DEFAULT = 'DEFAULT',
  BLACK = 'BLACK',
  WHITE = 'WHITE',
  RED = 'RED',
  BLUE = 'BLUE',
  YELLOW = 'YELLOW',
}

/** Internal ID used when the branch-store feature is off (a single store, so no branch needed). */
export const DEFAULT_BRANCH_STORE_ID = '000000';

export interface BranchStore {
  /** Internal ID, referenced by `Coworker.branchStoreId`. */
  internalId: string;
  name: string;
  /** Company registry ID (CNPJ in Brazil). */
  registryId: string;
  registeredAt: string; // ISO
}

export interface Coworker {
  id: string;
  name: string;
  registrationNumber: string;
  /** `BranchStore.internalId`, or DEFAULT_BRANCH_STORE_ID when branches are not used. */
  branchStoreId: string;
  registeredAt: string; // ISO
}

export interface Material {
  id: string;
  /** Main classification of the item (what it is). */
  type: MaterialType;
  size: MaterialSize;
  color: MaterialColor;
  /** Optional cost paid for the item. */
  value?: number;
  /** Number of times this item has come back from laundry. */
  laundryTimes: number;
  /** `BranchStore.internalId`, or DEFAULT_BRANCH_STORE_ID when branches are not used. */
  branchStoreId: string;
  barcode: string;
  registeredAt: string; // ISO
  status: ItemStatus;
  holderId?: string;
}

export interface HistoryEntry {
  id: string;
  at: string; // ISO
  type: ActionType;
  materialId: string;
  coworkerId?: string;
}

export type ActionError = 'notRegisteredCode' | 'invalidState' | 'coworkerRequired';
export type ActionResult =
  { ok: true; material: Material; coworker?: Coworker } | { ok: false; error: ActionError };

export type RegisterResult =
  | { ok: true; material: Material }
  | { ok: false; error: 'barcodeRequired' | 'barcodeDuplicate' | 'branchStoreNotFound' };

export type BranchStoreError = 'notFound' | 'nameRequired' | 'registryIdRequired';
export type BranchStoreResult =
  | { ok: true; branchStore: BranchStore }
  | { ok: false; error: BranchStoreError };

export type RegisterCoworkerError =
  | 'nameRequired'
  | 'registrationNumberRequired'
  | 'registrationNumberDuplicate'
  | 'branchStoreNotFound';
export type RegisterCoworkerResult =
  | { ok: true; coworker: Coworker }
  | { ok: false; error: RegisterCoworkerError };

export type UpdateCoworkerError = 'notFound' | RegisterCoworkerError;
export type UpdateCoworkerResult =
  | { ok: true; coworker: Coworker }
  | { ok: false; error: UpdateCoworkerError };

export type UpdateMaterialError =
  | 'notFound'
  | 'notAvailable'
  | 'barcodeRequired'
  | 'barcodeDuplicate'
  | 'branchStoreNotFound';
export type UpdateMaterialResult =
  | { ok: true; material: Material }
  | { ok: false; error: UpdateMaterialError };

export type UserRole = 'admin' | 'user';

export interface AuthUser {
  email: string;
  name: string;
  role: UserRole;
}

/** Allowed users are read from the mock file `src/app/mocks/users.json`. */
export const ALLOWED_USERS: AuthUser[] = usersMock as AuthUser[];
