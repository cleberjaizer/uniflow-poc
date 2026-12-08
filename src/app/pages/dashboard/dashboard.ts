import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ActionType, ItemStatus, MaterialType } from '../../core/models';
import { DataService } from '../../core/data.service';
import { LangService } from '../../core/lang.service';
import { StatusBadge } from '../../shared/status-badge';

const KEYS: Record<ActionType, string> = {
  registry: 'history.registry',
  checkout: 'history.checkout',
  checkin: 'history.checkin',
  'laundry-in': 'history.laundryIn',
  'laundry-out': 'history.laundryOut',
  lost: 'history.lost',
  damaged: 'history.damaged',
  retired: 'history.retired',
};

type CardFilter = 'all' | ItemStatus;

const CARD_TITLES: Record<CardFilter, string> = {
  all: 'dashboard.total',
  available: 'status.available',
  'checked-out': 'status.checkedOut',
  'laundry-pending': 'status.laundryPending',
  'in-laundry': 'status.inLaundry',
  lost: 'status.lost',
  damaged: 'status.damaged',
  retired: 'status.retired',
};

type CountKey =
  | 'total'
  | 'available'
  | 'checkedOut'
  | 'laundryPending'
  | 'inLaundry'
  | 'lost'
  | 'damaged'
  | 'retired';

interface Card {
  filter: CardFilter;
  count: CountKey;
  color: string;
  advanced?: boolean;
}

const CARDS: Card[] = [
  { filter: 'all', count: 'total', color: '' },
  { filter: 'available', count: 'available', color: 'text-emerald-600' },
  { filter: 'checked-out', count: 'checkedOut', color: 'text-amber-600' },
  { filter: 'in-laundry', count: 'inLaundry', color: 'text-sky-600' },
  { filter: 'laundry-pending', count: 'laundryPending', color: 'text-violet-600', advanced: true },
  { filter: 'damaged', count: 'damaged', color: 'text-orange-600', advanced: true },
  { filter: 'lost', count: 'lost', color: 'text-red-600', advanced: true },
  { filter: 'retired', count: 'retired', color: 'text-slate-500', advanced: true },
];

@Component({
  selector: 'app-dashboard',
  imports: [DatePipe, FormsModule, TranslocoPipe, StatusBadge],
  templateUrl: './dashboard.html',
})
export class Dashboard {
  data = inject(DataService);
  lang = inject(LangService);
  private transloco = inject(TranslocoService);
  private activeLang = toSignal(this.transloco.langChanges$);

  keys = KEYS;
  cardTitles = CARD_TITLES;
  cards = CARDS;
  types: ActionType[] = [
    'registry',
    'checkout',
    'checkin',
    'laundry-in',
    'laundry-out',
    'lost',
    'damaged',
    'retired',
  ];
  materialTypes = Object.values(MaterialType);

  search = signal('');
  filter = signal<'all' | ActionType>('all');

  selectedCard = signal<CardFilter | null>(null);
  showAdvanced = signal(false);
  materialSearch = signal('');
  typeFilter = signal<'all' | MaterialType>('all');

  visibleCards = computed(() => this.cards.filter((c) => !c.advanced || this.showAdvanced()));

  toggleAdvanced() {
    const next = !this.showAdvanced();
    this.showAdvanced.set(next);
    if (!next) {
      const current = this.selectedCard();
      if (current && this.cards.find((c) => c.filter === current)?.advanced) {
        this.showHistory();
      }
    }
  }

  selectCard(card: CardFilter) {
    this.selectedCard.set(card);
  }

  showHistory() {
    this.selectedCard.set(null);
    this.materialSearch.set('');
    this.typeFilter.set('all');
  }

  materialRows = computed(() => {
    this.activeLang();
    const card = this.selectedCard();
    const q = this.materialSearch().trim().toLowerCase();
    const tf = this.typeFilter();

    return this.data
      .materials()
      .filter((m) => !card || card === 'all' || m.status === card)
      .filter((m) => tf === 'all' || m.type === tf)
      .map((m) => ({ ...m, holder: this.data.coworkerById(m.holderId)?.name ?? '' }))
      .filter((m) => {
        const label = this.transloco.translate(`materialType.${m.type}`);
        const sizeLabel = this.transloco.translate(`materialSize.${m.size}`);
        const colorLabel = this.transloco.translate(`materialColor.${m.color}`);
        return (
          !q ||
          `${label} ${sizeLabel} ${colorLabel} ${m.barcode} ${m.holder}`.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt));
  });

  rows = computed(() => {
    const q = this.search().trim().toLowerCase();
    return this.data
      .history()
      .map((h) => {
        const m = this.data.materialById(h.materialId);
        return {
          id: h.id,
          at: h.at,
          type: h.type,
          item: m?.type,
          barcode: m?.barcode ?? '',
          laundryTimes: m?.laundryTimes ?? 0,
          coworker: this.data.coworkerById(h.coworkerId)?.name ?? '',
        };
      })
      .filter((r) => this.filter() === 'all' || r.type === this.filter())
      .filter((r) => !q || `${r.item} ${r.barcode} ${r.coworker}`.toLowerCase().includes(q));
  });
}
