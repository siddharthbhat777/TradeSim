import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Stock } from '../../../../models/stock';
import { CandleInterval, CandleResponse } from '../../../../models/candle';
import { OrderService } from '../../../../services/order/order-service';
import { WalletService } from '../../../../services/wallet/wallet-service';
import { PositionService } from '../../../../services/position/position-service';
import { TradingAccountService } from '../../../../services/trading-account/trading-account-service';
import { ForexService } from '../../../../services/forex/forex-service';
import { StockService } from '../../../../services/stock/stock-service';
import { NotificationService } from '../../../../services/notification/notification-service';
import { MarketDataService } from '../../../../services/market-data/market-data-service';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { Card } from '../../../../shared/components/card/card';
import { CandlestickChart, CandlestickData } from '../../../../shared/components/charts/candlestick-chart/candlestick-chart';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { SegmentedControl, SegmentOption } from '../../../../shared/components/segmented-control/segmented-control';
import { Drawer } from '../../../../shared/components/drawer/drawer';
import { Button } from '../../../../shared/components/button/button';
import { Skeleton } from '../../../../shared/components/loaders/skeleton/skeleton';
import { FormatCurrencyPipe } from '../../../../shared/pipes/format-currency-pipe';
import { OrderEstimateResponse } from '../../../../models/order';

import { StockHeader } from './stock-header/stock-header';
import { OrderTicket, OrderTicketPayload } from './order-ticket/order-ticket';
import { FundManagerMode } from '../../../components/fund-manager/fund-manager';
import { OrderReviewModal } from './order-review-modal/order-review-modal';
import { FundManagerModal } from './fund-manager-modal/fund-manager-modal';

@Component({
  selector: 'app-stock-details',
  imports: [
    DecimalPipe,
    FormsModule,
    Card,
    CandlestickChart,
    EmptyState,
    SegmentedControl,
    Drawer,
    Button,
    Skeleton,
    FormatCurrencyPipe,
    StockHeader,
    OrderTicket,
    FundManagerModal,
    OrderReviewModal
  ],
  templateUrl: './stock-details.html',
  styleUrl: './stock-details.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StockDetails implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly stockService = inject(StockService);
  private readonly orderService = inject(OrderService);
  readonly walletService = inject(WalletService);
  private readonly positionService = inject(PositionService);
  private readonly tradingAccountService = inject(TradingAccountService);
  private readonly forexService = inject(ForexService);
  private readonly notificationService = inject(NotificationService);
  private readonly marketDataService = inject(MarketDataService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly statSkeletons = [0, 1, 2, 3];
  readonly stock = signal<Stock | null>(null);
  private readonly stockId = computed(() => this.stock()?.id ?? null);
  readonly isLoading = signal<boolean>(true);
  readonly isLoadingChart = signal<boolean>(false);

  readonly supportedCurrencies = signal<string[]>([]);
  readonly chartData = signal<CandlestickData[]>([]);
  readonly selectedInterval = signal<CandleInterval>('ONE_DAY');

  readonly intervalOptions: SegmentOption<CandleInterval>[] = [
    { label: '1m', value: 'ONE_MINUTE' },
    { label: '5m', value: 'FIVE_MINUTES' },
    { label: '15m', value: 'FIFTEEN_MINUTES' },
    { label: '1h', value: 'ONE_HOUR' },
    { label: '1d', value: 'ONE_DAY' }
  ];

  readonly activeOrderPayload = signal<OrderTicketPayload | null>(null);

  readonly showReviewModal = signal<boolean>(false);
  readonly showSuccessDrawer = signal<boolean>(false);
  readonly showFundModal = signal<boolean>(false);

  readonly fundManagerMode = signal<FundManagerMode>('deposit');
  readonly fundTargetCurrency = signal<string>('INR');

  readonly isEstimatingOrder = signal<boolean>(false);
  readonly isSubmittingOrder = signal<boolean>(false);
  readonly isFetchingRate = signal<boolean>(false);

  readonly orderEstimate = signal<OrderEstimateResponse | null>(null);

  readonly baseCurrency = computed(() => this.tradingAccountService.tradingAccount()?.baseCurrency || 'INR');

  readonly baseBalance = computed(() => {
    const wallet = this.walletService.wallet();
    const bucket = wallet?.buckets.find(b => b.currency === this.baseCurrency());
    return bucket ? bucket.availableBalance : 0;
  });

  readonly availableShares = computed(() => {
    const currentId = this.stockId();
    if (!currentId) return 0;
    const position = this.positionService.positions().find(p => p.stockId === currentId);
    if (!position) return 0;
    return Math.max(0, position.quantity - position.lockedQuantity);
  });

  constructor() {
    effect((onCleanup) => {
      const id = this.stockId();
      const interval = this.selectedInterval();
      if (!id) return;

      this.isLoadingChart.set(true);
      const limit = interval === 'ONE_DAY' ? 500 : 200;

      const sub = this.stockService.getStockCandles(id, interval, limit).subscribe({
        next: (candles) => {
          this.chartData.set(candles.map(c => this.toCandlestickData(c)));
          this.isLoadingChart.set(false);
        },
        error: () => {
          this.chartData.set([]);
          this.isLoadingChart.set(false);
        }
      });

      onCleanup(() => sub.unsubscribe());
    });

    let lastStockTick = this.marketDataService.latestStockTick();
    effect(() => {
      const tick = this.marketDataService.latestStockTick();
      if (!tick || tick === lastStockTick) return;
      lastStockTick = tick;

      untracked(() => {
        if (this.stockId() !== tick.stockId) {
          return;
        }

        this.stock.update(s => s ? {
          ...s,
          currentPrice: tick.currentPrice,
          dayVolume: tick.dayVolume,
          marketCap: tick.marketCap > 0 ? tick.marketCap : s.marketCap
        } : null);

        const liveCandle = tick.candles[this.selectedInterval()];
        if (liveCandle) {
          this.upsertCandle(liveCandle);
        }
      });
    });
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.loadStock(id);
    }

    if (!this.walletService.wallet()) {
      this.walletService.loadWallet();
    }
    if (!this.tradingAccountService.tradingAccount()) {
      this.tradingAccountService.loadTradingAccount();
    }
    this.positionService.loadPositions();

    this.forexService.getSupportedCurrencies().subscribe(currencies => {
      this.supportedCurrencies.set(currencies);
    });

    this.notificationService.notificationEvents$.pipe(
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(event => {
      if (['ORDER_FILLED', 'ORDER_CANCELLED', 'MARGIN_LIQUIDATION', 'CAP_TABLE_ALLOCATION', 'IPO_ALLOTMENT'].includes(event.type)) {
        this.positionService.loadPositions();
        this.walletService.loadWallet();
      }
    });
  }

  loadStock(id: string): void {
    const navState = history.state;
    const hasNavStock = Boolean(navState && navState.stock && navState.stock.id === id);

    if (hasNavStock) {
      this.stock.set(navState.stock);
      this.isLoading.set(false);
    } else {
      this.isLoading.set(true);
    }

    this.stockService.getStock(id).subscribe({
      next: (data) => {
        this.stock.set(data);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        if (!hasNavStock) {
          this.toastService.danger('Failed to load stock details.');
          this.onBack();
        }
      }
    });
  }

  private upsertCandle(candle: CandleResponse): void {
    const incoming = this.toCandlestickData(candle);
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

  private toCandlestickData(c: CandleResponse): CandlestickData {
    return {
      time: c.time,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close
    };
  }

  onBack(): void {
    const exchangeId = this.stock()?.exchangeId;
    if (exchangeId) {
      this.router.navigate(['../'], {
        relativeTo: this.route,
        queryParams: { exchange: exchangeId }
      });
      return;
    }
    this.router.navigate(['../'], { relativeTo: this.route });
  }

  onReviewOrder(payload: OrderTicketPayload): void {
    const currentStock = this.stock();
    if (!currentStock) return;

    if (payload.orderType === 'LIMIT' && (!payload.limitPrice || payload.limitPrice <= 0)) {
      this.toastService.danger('Please enter a valid limit price.');
      return;
    }

    if (payload.orderQuantity <= 0) {
      this.toastService.danger('Quantity must be greater than zero.');
      return;
    }

    this.activeOrderPayload.set(payload);
    this.showReviewModal.set(true);
    this.isEstimatingOrder.set(true);
    this.orderEstimate.set(null);

    this.orderService.estimateOrder({
      stockId: currentStock.id,
      quantity: payload.orderQuantity,
      side: payload.orderSide,
      orderType: payload.orderType,
      timeInForce: payload.timeInForce,
      limitPrice: payload.orderType === 'LIMIT' ? payload.limitPrice : null,
      fundingCurrency: payload.fundingCurrency
    }).subscribe({
      next: (estimate) => {
        this.orderEstimate.set(estimate);
        this.isEstimatingOrder.set(false);
      },
      error: () => {
        this.isEstimatingOrder.set(false);
        this.showReviewModal.set(false);
      }
    });
  }

  onExecuteOrder(): void {
    const payload = this.activeOrderPayload();
    const currentStock = this.stock();
    if (!payload || !currentStock) return;

    this.isSubmittingOrder.set(true);

    this.orderService.createOrder({
      stockId: currentStock.id,
      quantity: payload.orderQuantity,
      side: payload.orderSide,
      orderType: payload.orderType,
      timeInForce: payload.timeInForce,
      limitPrice: payload.orderType === 'LIMIT' ? payload.limitPrice : null,
      fundingCurrency: payload.fundingCurrency
    }).subscribe({
      next: () => {
        this.walletService.loadWallet();
        this.positionService.loadPositions();
        this.isSubmittingOrder.set(false);
        this.showReviewModal.set(false);
        this.showSuccessDrawer.set(true);
      },
      error: () => {
        this.isSubmittingOrder.set(false);
      }
    });
  }

  onOpenDeposit(currency?: string): void {
    const target = currency || this.activeOrderPayload()?.fundingCurrency || this.baseCurrency();
    this.fundTargetCurrency.set(target);

    const base = this.baseCurrency();
    this.fundManagerMode.set(this.baseBalance() > 0 && target !== base ? 'convert' : 'deposit');
    this.showFundModal.set(true);
  }

  onFundModalClosed(): void {
    this.showFundModal.set(false);
    this.refreshEstimateAfterFunding();
  }

  private refreshEstimateAfterFunding(): void {
    const currentStock = this.stock();
    if (!this.orderEstimate() || !this.activeOrderPayload() || !currentStock) {
      return;
    }

    const p = this.activeOrderPayload()!;
    this.isEstimatingOrder.set(true);

    this.orderService.estimateOrder({
      stockId: currentStock.id,
      quantity: p.orderQuantity,
      side: p.orderSide,
      orderType: p.orderType,
      timeInForce: p.timeInForce,
      limitPrice: p.orderType === 'LIMIT' ? p.limitPrice : null,
      fundingCurrency: p.fundingCurrency
    }).subscribe({
      next: (estimate) => {
        this.orderEstimate.set(estimate);
        this.isEstimatingOrder.set(false);
      },
      error: () => {
        this.isEstimatingOrder.set(false);
      }
    });
  }

  onSuccessDrawerClosed(): void {
    this.showSuccessDrawer.set(false);
  }

  onBackToMarket(): void {
    this.showSuccessDrawer.set(false);
    setTimeout(() => this.onBack(), 300);
  }
}