import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Card } from '../../../../shared/components/card/card';
import { Badge } from '../../../../shared/components/badge/badge';
import { Table, TableColumn, TableCellDirective } from '../../../../shared/components/table/table';
import { Dropdown, DropdownOption } from '../../../../shared/components/dropdown/dropdown';
import { CandlestickChart, CandlestickData } from '../../../../shared/components/charts/candlestick-chart/candlestick-chart';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { Button } from '../../../../shared/components/button/button';
import { Skeleton } from '../../../../shared/components/loaders/skeleton/skeleton';
import { ExchangeService } from '../../../../services/exchange/exchange-service';
import { MarketIndexService } from '../../../../services/market-index/market-index-service';
import { UserService } from '../../../../services/user/user-service';
import { CompanyService } from '../../../../services/company/company-service';
import { IpoService } from '../../../../services/ipo/ipo-service';
import { ListingService } from '../../../../services/listing/listing-service';
import { WalletService } from '../../../../services/wallet/wallet-service';
import { DataSyncService } from '../../../../services/data-sync/data-sync-service';
import { MarketDataService } from '../../../../services/market-data/market-data-service';
import { Exchange } from '../../../../models/exchange';
import { MarketIndex } from '../../../../models/market-index';
import { CandleResponse } from '../../../../models/candle';

interface DashboardStats {
  totalUsers: number;
  activeCompanies: number;
  pendingApprovals: number;
  activeExchanges: number;
}

interface PendingAction {
  id: string;
  type: 'IPO' | 'Listing' | 'Wallet';
  entityName: string;
  submittedAt: string;
}

@Component({
  selector: 'app-dashboard',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    Card,
    Badge,
    Table,
    TableCellDirective,
    Dropdown,
    CandlestickChart,
    EmptyState,
    Button,
    Skeleton
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Dashboard implements OnInit {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly exchangeService = inject(ExchangeService);
  private readonly marketIndexService = inject(MarketIndexService);
  private readonly userService = inject(UserService);
  private readonly companyService = inject(CompanyService);
  private readonly ipoService = inject(IpoService);
  private readonly listingService = inject(ListingService);
  private readonly walletService = inject(WalletService);
  private readonly dataSync = inject(DataSyncService);
  private readonly marketDataService = inject(MarketDataService);
  private readonly destroyRef = inject(DestroyRef);

  readonly kpiSkeletonItems = [0, 1, 2, 3];
  readonly isDashboardLoading = signal(true);
  readonly isIndicesLoading = signal(false);
  readonly isChartLoading = signal(false);
  readonly isMarketPulseLoading = computed(
    () => this.isDashboardLoading() || this.isIndicesLoading() || this.isChartLoading()
  );

  readonly stats = signal<DashboardStats | null>(null);

  readonly exchanges = signal<Exchange[]>([]);
  readonly exchangeOptions = computed<DropdownOption<string>[]>(() =>
    this.exchanges().map(e => ({ label: e.code, value: e.id, fullName: e.name }))
  );
  readonly selectedExchangeId = signal<string | null>(null);
  readonly selectedExchangeCurrency = computed(() => {
    const id = this.selectedExchangeId();
    return this.exchanges().find(e => e.id === id)?.currency || 'USD';
  });

  readonly indices = signal<MarketIndex[]>([]);
  readonly indexOptions = computed<DropdownOption<string>[]>(() =>
    this.indices().map(i => ({ label: i.name, value: i.id }))
  );
  readonly selectedIndexId = signal<string | null>(null);

  readonly chartData = signal<CandlestickData[]>([]);

  readonly pendingActions = signal<PendingAction[]>([]);
  readonly actionColumns = signal<TableColumn<PendingAction>[]>([
    { key: 'type', header: 'Request Type', width: '140px' },
    { key: 'entityName', header: 'Entity / Subject' },
    { key: 'submittedAt', header: 'Date Submitted' },
    { key: 'id', header: '', align: 'right', width: '60px' }
  ]);

  constructor() {
    effect((onCleanup) => {
      const exchangeId = this.selectedExchangeId();
      if (!exchangeId) {
        this.indices.set([]);
        this.selectedIndexId.set(null);
        this.isIndicesLoading.set(false);
        return;
      }

      this.isIndicesLoading.set(true);
      this.isChartLoading.set(true);

      const sub = this.marketIndexService.getIndicesByExchange(exchangeId).subscribe({
        next: (indices) => {
          this.indices.set(indices);
          this.isIndicesLoading.set(false);
          if (indices.length > 0) {
            this.selectedIndexId.set(indices[0].id);
          } else {
            this.selectedIndexId.set(null);
            this.isChartLoading.set(false);
          }
        },
        error: () => {
          this.indices.set([]);
          this.selectedIndexId.set(null);
          this.isIndicesLoading.set(false);
          this.isChartLoading.set(false);
        }
      });

      onCleanup(() => sub.unsubscribe());
    });

    effect((onCleanup) => {
      const indexId = this.selectedIndexId();
      if (!indexId) {
        this.chartData.set([]);
        if (!untracked(() => this.isIndicesLoading())) {
          this.isChartLoading.set(false);
        }
        return;
      }

      this.isChartLoading.set(true);

      const sub = this.marketIndexService.getIndexCandles(indexId, 'ONE_DAY', 365).subscribe({
        next: (candles) => {
          this.chartData.set(candles.map(c => ({
            time: c.time,
            open: c.open,
            high: c.high,
            low: c.low,
            close: c.close
          })));
          this.isChartLoading.set(false);
        },
        error: () => {
          this.chartData.set([]);
          this.isChartLoading.set(false);
        }
      });

      onCleanup(() => sub.unsubscribe());
    });

    let lastIndexTick = this.marketDataService.latestIndexTick();
    effect(() => {
      const tick = this.marketDataService.latestIndexTick();
      if (!tick || tick === lastIndexTick) return;
      lastIndexTick = tick;

      untracked(() => {
        if (this.selectedIndexId() !== tick.indexId) {
          return;
        }

        const dailyCandle = tick.candles['ONE_DAY'];
        if (dailyCandle) {
          this.upsertCandle(dailyCandle);
        }
      });
    });
  }

  ngOnInit(): void {
    this.loadDashboardData(false);

    this.dataSync.syncEvents$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(event => {
      if (['WALLET_UPDATE', 'LISTING_UPDATE', 'IPO_UPDATE', 'VISIBILITY_UPDATE'].includes(event.type as string)) {
        this.loadDashboardData(true);
      }
    });
  }

  onExchangeChange(val: string | null): void {
    if (val) {
      this.selectedExchangeId.set(val);
    } else {
      const current = this.selectedExchangeId();
      this.selectedExchangeId.set(null);
      setTimeout(() => this.selectedExchangeId.set(current));
    }
  }

  onIndexChange(val: string | null): void {
    if (val) {
      this.selectedIndexId.set(val);
    } else {
      const current = this.selectedIndexId();
      this.selectedIndexId.set(null);
      setTimeout(() => this.selectedIndexId.set(current));
    }
  }

  onActionClick(row: PendingAction): void {
    this.router.navigate(['../approvals'], {
      relativeTo: this.route,
      queryParams: { type: row.type }
    });
  }

  goToApprovals(): void {
    this.router.navigate(['../approvals'], {
      relativeTo: this.route
    });
  }

  getBadgeColor(type: string): 'accent' | 'secondary' | 'primary' | 'success' | 'warning' | 'danger' {
    switch (type) {
      case 'IPO': return 'accent';
      case 'Listing': return 'success';
      case 'Wallet': return 'primary';
      default: return 'primary';
    }
  }

  private loadDashboardData(silent: boolean): void {
    if (!silent) {
      this.isDashboardLoading.set(true);
    }

    forkJoin({
      users: this.userService.getAllUsers().pipe(catchError(() => of([]))),
      companies: this.companyService.getCompanies().pipe(catchError(() => of([]))),
      exchanges: this.exchangeService.getExchanges().pipe(catchError(() => of([]))),
      pendingIpos: this.ipoService.getPendingIpos().pipe(catchError(() => of([]))),
      pendingListings: this.listingService.getPendingExchangeRequests().pipe(catchError(() => of([]))),
      pendingWallets: this.walletService.getPendingMultiCurrencyRequests().pipe(catchError(() => of([])))
    }).subscribe({
      next: ({ users, companies, exchanges, pendingIpos, pendingListings, pendingWallets }) => {
        this.exchanges.set(exchanges);
        if (exchanges.length > 0 && !this.selectedExchangeId()) {
          this.selectedExchangeId.set(exchanges[0].id);
        }

        const nonAdminUsers = users.filter(u => u.role !== 'ADMIN');

        this.stats.set({
          totalUsers: nonAdminUsers.length,
          activeCompanies: companies.filter(c => c.status === 'ACTIVE').length,
          activeExchanges: exchanges.filter(e => e.status === 'ACTIVE').length,
          pendingApprovals: pendingIpos.length + pendingListings.length + pendingWallets.length
        });

        const now = new Date().toISOString();
        const actions: PendingAction[] = [
          ...pendingListings.map(l => ({
            id: l.id,
            type: 'Listing' as const,
            entityName: l.symbol,
            submittedAt: l.createdAt
          })),
          ...pendingIpos.map(i => ({
            id: i.id,
            type: 'IPO' as const,
            entityName: i.symbol,
            submittedAt: i.createdAt
          })),
          ...pendingWallets.map(w => {
            const matchedUser = users.find(u => u.id === w.userId);
            const displayName = matchedUser ? matchedUser.fullName : `User ID: ${w.userId}`;
            return {
              id: w.id,
              type: 'Wallet' as const,
              entityName: `${displayName} (Wallet Upgrade)`,
              submittedAt: w.createdAt || now
            };
          })
        ];

        actions.sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
        this.pendingActions.set(actions.slice(0, 5));
        this.isDashboardLoading.set(false);
      },
      error: () => {
        this.isDashboardLoading.set(false);
      }
    });
  }

  private upsertCandle(candle: CandleResponse): void {
    const incoming: CandlestickData = {
      time: candle.time,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close
    };

    this.chartData.update(existing => {
      if (existing.length === 0) {
        return [incoming];
      }
      const lastIndex = existing.length - 1;
      if (existing[lastIndex].time === incoming.time) {
        const updated = [...existing];
        updated[lastIndex] = incoming;
        return updated;
      }
      return [...existing, incoming];
    });
  }
}