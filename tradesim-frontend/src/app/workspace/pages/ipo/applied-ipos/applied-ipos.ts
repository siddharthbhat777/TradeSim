import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { DatePipe, SlicePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { IpoService } from '../../../../services/ipo/ipo-service';
import { StockService } from '../../../../services/stock/stock-service';
import { TradingAccountService } from '../../../../services/trading-account/trading-account-service';
import { NotificationService } from '../../../../services/notification/notification-service';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { IpoSubscriptionResponse } from '../../../../models/ipo';
import { Stock } from '../../../../models/stock';
import { Card } from '../../../../shared/components/card/card';
import { Table, TableCellDirective, TableColumn, TableExpandedRowDirective } from '../../../../shared/components/table/table';
import { CustomInput } from '../../../../shared/components/input/input';
import { InputDirective } from '../../../../shared/directives/input';
import { Dropdown, DropdownOption } from '../../../../shared/components/dropdown/dropdown';
import { Badge } from '../../../../shared/components/badge/badge';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { FormatCurrencyPipe } from '../../../../shared/pipes/format-currency-pipe';

export interface MappedIpoSubscription extends IpoSubscriptionResponse {
  symbol: string;
}

@Component({
  selector: 'app-applied-ipos',
  imports: [
    DatePipe,
    SlicePipe,
    FormsModule,
    Card,
    Table,
    TableCellDirective,
    TableExpandedRowDirective,
    CustomInput,
    InputDirective,
    Dropdown,
    Badge,
    EmptyState,
    FormatCurrencyPipe
  ],
  templateUrl: './applied-ipos.html',
  styleUrl: './applied-ipos.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AppliedIpos implements OnInit {
  private readonly ipoService = inject(IpoService);
  private readonly stockService = inject(StockService);
  private readonly tradingAccountService = inject(TradingAccountService);
  private readonly notificationService = inject(NotificationService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly baseCurrency = computed(() => this.tradingAccountService.tradingAccount()?.baseCurrency || 'INR');

  readonly rawSubscriptions = signal<IpoSubscriptionResponse[]>([]);
  readonly stocks = signal<Stock[]>([]);
  readonly isLoading = signal<boolean>(true);

  readonly searchQuery = signal<string>('');
  readonly selectedStatus = signal<string>('ALL');

  readonly statusOptions: DropdownOption[] = [
    { label: 'All Statuses', value: 'ALL' },
    { label: 'Submitted', value: 'SUBMITTED' },
    { label: 'Allotted', value: 'ALLOTTED' },
    { label: 'Not Allotted', value: 'NOT_ALLOTTED' }
  ];

  readonly mappedSubscriptions = computed<MappedIpoSubscription[]>(() => {
    const stockById = new Map(this.stocks().map(stock => [stock.id, stock]));

    return this.rawSubscriptions().map(sub => {
      const stock = stockById.get(sub.stockId);
      return {
        ...sub,
        symbol: stock?.symbol || sub.symbol || 'UNKNOWN'
      };
    });
  });

  readonly processedSubscriptions = computed<MappedIpoSubscription[]>(() => {
    let filtered = [...this.mappedSubscriptions()];

    const query = this.searchQuery().toLowerCase().trim();
    if (query) {
      filtered = filtered.filter(sub => sub.symbol.toLowerCase().includes(query));
    }

    if (this.selectedStatus() !== 'ALL') {
      filtered = filtered.filter(sub => sub.status === this.selectedStatus());
    }

    return filtered;
  });

  readonly columns: TableColumn<MappedIpoSubscription>[] = [
    { key: 'symbol', header: 'Symbol' },
    { key: 'issuePrice', header: 'Issue Price', align: 'right' },
    { key: 'lockedAmount', header: 'Locked Amount', align: 'right' },
    { key: 'allottedShares', header: 'Allotted Shares', align: 'right' },
    { key: 'status', header: 'Status', align: 'center' },
    { key: 'createdAt', header: 'Applied On', align: 'right' }
  ];

  readonly currentPage = signal<number>(1);
  readonly pageSize = signal<number>(10);

  ngOnInit(): void {
    if (!this.tradingAccountService.tradingAccount()) {
      this.tradingAccountService.loadTradingAccount();
    }
    this.loadData();

    this.notificationService.notificationEvents$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(event => {
      if (event.type === 'IPO_ALLOTMENT') {
        this.loadData();
      }
    });
  }

  loadData(): void {
    this.isLoading.set(true);

    forkJoin({
      stocks: this.stockService.getStocks(),
      subscriptions: this.ipoService.getMySubscriptions()
    }).subscribe({
      next: ({ stocks, subscriptions }) => {
        this.stocks.set(stocks);
        this.rawSubscriptions.set(subscriptions);
        this.isLoading.set(false);
      },
      error: () => this.isLoading.set(false)
    });
  }

  copyId(id: string): void {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(id).then(() => {
        this.toastService.success('Subscription ID copied to clipboard');
      });
    }
  }
}