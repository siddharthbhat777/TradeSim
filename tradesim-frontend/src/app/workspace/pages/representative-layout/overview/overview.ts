import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { SlicePipe } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';

import { Card } from '../../../../shared/components/card/card';
import { Badge } from '../../../../shared/components/badge/badge';
import { Alert } from '../../../../shared/components/alert/alert';
import { PriceIndicator } from '../../../../shared/components/price-indicator/price-indicator';
import { AreaChart, AreaChartData } from '../../../../shared/components/charts/area-chart/area-chart';
import { Table, TableColumn, TableCellDirective } from '../../../../shared/components/table/table';
import { Skeleton } from '../../../../shared/components/loaders/skeleton/skeleton';
import { FormatCurrencyPipe } from '../../../../shared/pipes/format-currency-pipe';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { CustomInput } from '../../../../shared/components/input/input';
import { InputDirective } from '../../../../shared/directives/input';

import { CompanyService } from '../../../../services/company/company-service';
import { StockService } from '../../../../services/stock/stock-service';
import { ExchangeService } from '../../../../services/exchange/exchange-service';
import { MarketDataService } from '../../../../services/market-data/market-data-service';

import { CompanyResponse, CompanyRepresentativeAssignmentResponse } from '../../../../models/company';
import { Stock } from '../../../../models/stock';
import { Exchange } from '../../../../models/exchange';

@Component({
  selector: 'app-overview',
  imports: [
    SlicePipe,
    Card,
    Badge,
    Alert,
    PriceIndicator,
    AreaChart,
    Table,
    TableCellDirective,
    Skeleton,
    FormatCurrencyPipe,
    CustomInput,
    InputDirective
  ],
  templateUrl: './overview.html',
  styleUrl: './overview.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Overview {
  private readonly route = inject(ActivatedRoute);
  private readonly companyService = inject(CompanyService);
  private readonly stockService = inject(StockService);
  private readonly exchangeService = inject(ExchangeService);
  private readonly marketDataService = inject(MarketDataService);
  private readonly toast = inject(ToastService);

  private readonly paramMap = toSignal(this.route.paramMap);
  private readonly companyId = computed(() =>
    this.paramMap()?.get('companyId') ?? this.route.parent?.snapshot.paramMap.get('companyId') ?? null
  );

  readonly metricSkeletons = [0, 1, 2, 3];
  readonly identitySkeletons = [0, 1, 2, 3, 4, 5];

  readonly isLoading = signal(true);
  readonly isChartLoading = signal(false);
  readonly company = signal<CompanyResponse | null>(null);
  readonly stock = signal<Stock | null>(null);
  readonly exchange = signal<Exchange | null>(null);

  readonly allRepresentatives = signal<CompanyRepresentativeAssignmentResponse[]>([]);
  readonly searchQuery = signal('');

  readonly chartData = signal<AreaChartData[]>([]);

  readonly needsOnboardingAlert = computed(() => {
    const currentCompany = this.company();
    const currentStock = this.stock();
    if (!currentCompany) return false;
    return currentCompany.status !== 'ACTIVE' || !currentStock || currentStock.status !== 'ACTIVE';
  });

  readonly filteredRepresentatives = computed(() => {
    const query = this.searchQuery().toLowerCase().trim();
    const reps = this.allRepresentatives();

    if (!query) return reps;

    return reps.filter(rep =>
      rep.userId.toLowerCase().includes(query) ||
      (rep.fullName && rep.fullName.toLowerCase().includes(query)) ||
      (rep.email && rep.email.toLowerCase().includes(query))
    );
  });

  readonly representativeColumns = signal<TableColumn<CompanyRepresentativeAssignmentResponse>[]>([
    { key: 'name', header: 'Representative Name' },
    { key: 'email', header: 'Email Address' },
    { key: 'userId', header: 'User ID' },
    { key: 'assignmentRole', header: 'Role' },
    { key: 'status', header: 'Status', align: 'right' }
  ]);

  constructor() {
    effect((onCleanup) => {
      const id = this.companyId();
      if (!id) return;

      this.isLoading.set(true);
      this.isChartLoading.set(false);
      let innerSub: { unsubscribe: () => void } | undefined;
      let candleSub: { unsubscribe: () => void } | undefined;

      const companySub = this.companyService.getCompany(id).subscribe({
        next: (companyRes) => {
          this.company.set(companyRes);

          innerSub = forkJoin({
            stocks: this.stockService.getStocks(),
            exchanges: this.exchangeService.getExchanges(),
            reps: this.companyService.getRepresentatives(id)
          }).subscribe({
            next: ({ stocks, exchanges, reps }) => {
              const matchedStock = stocks.find(stock => stock.symbol === companyRes.code || stock.companyName === companyRes.name) ?? null;
              this.stock.set(matchedStock);

              if (matchedStock) {
                const matchedExchange = exchanges.find(exchange => exchange.id === matchedStock.exchangeId) ?? null;
                this.exchange.set(matchedExchange);
                this.isChartLoading.set(true);

                candleSub = this.stockService.getStockCandles(matchedStock.id, 'ONE_DAY', 365).subscribe({
                  next: (candles) => {
                    this.chartData.set(candles.map(candle => ({ time: candle.time, value: candle.close })));
                    this.isChartLoading.set(false);
                  },
                  error: () => {
                    this.chartData.set([]);
                    this.isChartLoading.set(false);
                  }
                });
              } else {
                this.exchange.set(null);
                this.chartData.set([]);
                this.isChartLoading.set(false);
              }

              this.allRepresentatives.set(reps);
              this.isLoading.set(false);
            },
            error: () => {
              this.isChartLoading.set(false);
              this.isLoading.set(false);
            }
          });
        },
        error: () => {
          this.isChartLoading.set(false);
          this.isLoading.set(false);
        }
      });

      onCleanup(() => {
        companySub.unsubscribe();
        innerSub?.unsubscribe();
        candleSub?.unsubscribe();
      });
    });

    let lastStockTick = this.marketDataService.latestStockTick();
    effect(() => {
      const tick = this.marketDataService.latestStockTick();
      if (!tick || tick === lastStockTick) return;
      lastStockTick = tick;

      untracked(() => {
        const currentStock = this.stock();
        if (!currentStock || currentStock.id !== tick.stockId) {
          return;
        }

        this.stock.update(stock => stock ? {
          ...stock,
          currentPrice: tick.currentPrice,
          dayVolume: tick.dayVolume,
          marketCap: tick.marketCap > 0 ? tick.marketCap : stock.marketCap
        } : null);

        const dailyCandle = tick.candles['ONE_DAY'];
        if (dailyCandle) {
          this.chartData.update(existing => {
            const point: AreaChartData = { time: dailyCandle.time, value: dailyCandle.close };
            if (existing.length === 0) {
              return [point];
            }
            const lastIndex = existing.length - 1;
            if (existing[lastIndex].time === point.time) {
              const updated = [...existing];
              updated[lastIndex] = point;
              return updated;
            }
            return [...existing, point];
          });
        }
      });
    });
  }

  updateSearch(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.searchQuery.set(input.value);
  }

  copyToClipboard(text: string, label: string): void {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(() => {
      this.toast.success(`${label} copied to clipboard.`);
    }).catch(() => {
      this.toast.danger('Failed to copy to clipboard.');
    });
  }
}