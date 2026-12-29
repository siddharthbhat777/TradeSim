import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { Card } from '../../../../shared/components/card/card';
import { PieChart, PieChartData } from '../../../../shared/components/charts/pie-chart-container/pie-chart/pie-chart';
import { Skeleton } from '../../../../shared/components/loaders/skeleton/skeleton';
import { Modal } from '../../../../shared/components/modal/modal';
import { Button } from '../../../../shared/components/button/button';
import { CustomInput } from '../../../../shared/components/input/input';
import { InputDirective } from '../../../../shared/directives/input';
import { FormatCurrencyPipe } from '../../../../shared/pipes/format-currency-pipe';

const MAX_DIRECT_SLICES = 6;
const TOP_SLICES_WHEN_GROUPED = 5;
const COMPACT_VALUE_THRESHOLD = 100_000;

export interface AllocationEntry extends PieChartData {
  percentage: number;
  isOthers?: boolean;
}

@Component({
  selector: 'app-allocation',
  imports: [
    DecimalPipe,
    Card,
    PieChart,
    Skeleton,
    Modal,
    Button,
    CustomInput,
    InputDirective,
    FormatCurrencyPipe
  ],
  templateUrl: './allocation.html',
  styleUrl: './allocation.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Allocation {
  readonly data = input.required<PieChartData[]>();
  readonly baseCurrency = input.required<string>();
  readonly isLoading = input<boolean>(false);

  readonly activeSliceId = signal<string | null>(null);
  readonly showFullAllocationModal = signal<boolean>(false);
  readonly searchQuery = signal<string>('');

  readonly totalValue = computed(() =>
    this.data().reduce((sum, item) => sum + Math.max(0, item.value), 0)
  );

  readonly sortedEntries = computed<AllocationEntry[]>(() => {
    const total = this.totalValue();
    return [...this.data()]
      .filter(item => item.value > 0)
      .sort((a, b) => b.value - a.value)
      .map(item => ({
        ...item,
        percentage: total > 0 ? (item.value / total) * 100 : 0
      }));
  });

  readonly hasOverflow = computed(() => this.sortedEntries().length > MAX_DIRECT_SLICES);

  readonly chartEntries = computed<AllocationEntry[]>(() => {
    const all = this.sortedEntries();
    if (all.length <= MAX_DIRECT_SLICES) {
      return all;
    }

    const top = all.slice(0, TOP_SLICES_WHEN_GROUPED);
    const rest = all.slice(TOP_SLICES_WHEN_GROUPED);
    const othersValue = rest.reduce((sum, item) => sum + item.value, 0);
    const total = this.totalValue();

    return [
      ...top,
      {
        id: 'others',
        label: `Others (${rest.length})`,
        value: othersValue,
        color: 'var(--text-muted)',
        percentage: total > 0 ? (othersValue / total) * 100 : 0,
        isOthers: true
      }
    ];
  });

  readonly filteredModalEntries = computed<AllocationEntry[]>(() => {
    const query = this.searchQuery().toLowerCase().trim();
    const entries = this.sortedEntries();
    if (!query) {
      return entries;
    }
    return entries.filter(entry => entry.label.toLowerCase().includes(query));
  });

  readonly useCompactTotal = computed(() => this.totalValue() >= COMPACT_VALUE_THRESHOLD);

  shouldUseCompact(value: number): boolean {
    return Math.abs(value) >= COMPACT_VALUE_THRESHOLD;
  }

  onLegendItemClick(entry: AllocationEntry): void {
    if (entry.isOthers) {
      this.openFullAllocationModal();
    }
  }

  openFullAllocationModal(): void {
    this.searchQuery.set('');
    this.showFullAllocationModal.set(true);
  }

  closeFullAllocationModal(): void {
    this.showFullAllocationModal.set(false);
    this.searchQuery.set('');
  }

  updateSearch(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    this.searchQuery.set(inputEl.value);
  }
}