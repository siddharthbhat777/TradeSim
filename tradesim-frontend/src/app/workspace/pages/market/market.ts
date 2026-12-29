import { ChangeDetectionStrategy, Component, computed, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { AuthService } from '../../../services/auth/auth-service';
import { ExchangeService } from '../../../services/exchange/exchange-service';
import { MarketIndexService } from '../../../services/market-index/market-index-service';
import { StockService } from '../../../services/stock/stock-service';
import { MarketDataService } from '../../../services/market-data/market-data-service';
import { TradingAccountService } from '../../../services/trading-account/trading-account-service';
import { Exchange } from '../../../models/exchange';
import { MarketIndex } from '../../../models/market-index';
import { Stock } from '../../../models/stock';
import { CandleInterval, CandleResponse } from '../../../models/candle';
import { Dropdown } from '../../../shared/components/dropdown/dropdown';
import { Card } from '../../../shared/components/card/card';
import { EmptyState } from '../../../shared/components/empty-state/empty-state';
import { CustomInput } from '../../../shared/components/input/input';
import { InputDirective } from '../../../shared/directives/input';
import { Button } from '../../../shared/components/button/button';
import { Table, TableCellDirective } from '../../../shared/components/table/table';
import { Badge } from '../../../shared/components/badge/badge';
import { Drawer } from '../../../shared/components/drawer/drawer';
import { Slider } from '../../../shared/components/slider/slider';
import { CheckboxGroup } from '../../../shared/components/checkbox/checkbox-group/checkbox-group';
import { SegmentedControl, SegmentOption } from '../../../shared/components/segmented-control/segmented-control';
import { CandlestickChart, CandlestickData } from '../../../shared/components/charts/candlestick-chart/candlestick-chart';
import { Skeleton } from '../../../shared/components/loaders/skeleton/skeleton';
import { Clock } from './clock/clock';
import { FormatCurrencyPipe } from '../../../shared/pipes/format-currency-pipe';

let lastMarketUsername: string | null = null;

@Component({
  selector: 'app-market',
  imports: [
    DecimalPipe,
    FormsModule,
    Dropdown,
    Card,
    EmptyState,
    CustomInput,
    InputDirective,
    Button,
    Table,
    TableCellDirective,
    Badge,
    Drawer,
    Slider,
    CheckboxGroup,
    SegmentedControl,
    CandlestickChart,
    Skeleton,
    Clock,
    FormatCurrencyPipe
  ],
  templateUrl: './market.html',
  styleUrl: './market.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Market implements OnInit {
  private readonly authService = inject(AuthService, { optional: true });
  private readonly exchangeService = inject(ExchangeService);
  private readonly marketIndexService = inject(MarketIndexService);
  private readonly stockService = inject(StockService);
  private readonly marketDataService = inject(MarketDataService);
  private readonly tradingAccountService = inject(TradingAccountService, { optional: true });
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly isFilterDrawerOpen = signal<boolean>(false);
  readonly isLoadingStocks = signal<boolean>(true);
  readonly isLoadingExchanges = signal<boolean>(true);
  readonly isLoadingIndices = signal<boolean>(false);
  readonly isLoadingChart = signal<boolean>(false);
  readonly isChartLoading = computed(
    () => this.isLoadingExchanges() || this.isLoadingIndices() || this.isLoadingChart()
  );

  readonly exchanges = signal<Exchange[]>([]);
  readonly selectedExchangeId = signal<string | null>(null);

  readonly indices = signal<MarketIndex[]>([]);
  readonly selectedIndexId = signal<string | null>(null);
  readonly selectedInterval = signal<CandleInterval>('ONE_DAY');

  readonly intervalOptions: SegmentOption<CandleInterval>[] = [
    { label: '1m', value: 'ONE_MINUTE' },
    { label: '5m', value: 'FIVE_MINUTES' },
    { label: '15m', value: 'FIFTEEN_MINUTES' },
    { label: '1h', value: 'ONE_HOUR' },
    { label: '1d', value: 'ONE_DAY' }
  ];

  readonly rawStocks = signal<Stock[]>([]);
  readonly indexChartData = signal<CandlestickData[]>([]);

  readonly searchQuery = signal<string>('');
  readonly sortBy = signal<string>('SYMBOL_ASC');

  readonly appliedSectors = signal<string[]>([]);
  readonly appliedStatuses = signal<string[]>([]);
  readonly appliedMarketCapCategories = signal<string[]>([]);

  readonly draftSectors = signal<string[]>([]);
  readonly draftStatuses = signal<string[]>([]);
  readonly draftMarketCapCategories = signal<string[]>([]);

  readonly currentExchangeCurrency = computed(() => {
    const id = this.selectedExchangeId();
    const exchange = this.exchanges().find(item => item.id === id);
    return exchange?.currency || 'USD';
  });

  readonly exchangeStocks = computed(() => {
    const id = this.selectedExchangeId();
    if (!id) return [];
    return this.rawStocks().filter(stock => stock.exchangeId === id);
  });

  readonly priceRangeBounds = computed(() => {
    const data = this.exchangeStocks();
    if (data.length === 0) return { min: 0, max: 100 };

    const maxPrice = Math.max(...data.map(stock => stock.currentPrice));
    return {
      min: 0,
      max: (Math.ceil(maxPrice / 100) * 100) + 100
    };
  });

  readonly priceSliderStep = computed(() => {
    return Math.max(1, Math.floor(this.priceRangeBounds().max / 100));
  });

  readonly _appliedPriceRange = signal<[number, number] | null>(null);
  readonly _draftPriceRange = signal<[number, number] | null>(null);

  readonly appliedPriceRange = computed(() => {
    const val = this._appliedPriceRange();
    return val ? val : [this.priceRangeBounds().min, this.priceRangeBounds().max] as [number, number];
  });

  readonly draftPriceRange = computed(() => {
    const val = this._draftPriceRange();
    return val ? val : [this.priceRangeBounds().min, this.priceRangeBounds().max] as [number, number];
  });

  readonly exchangeOptions = computed(() =>
    this.exchanges().map(exchange => ({
      label: exchange.name,
      value: exchange.id,
      code: exchange.code,
      currency: exchange.currency,
      status: exchange.status
    }))
  );

  readonly indexOptions = computed(() =>
    this.indices().map(index => ({ label: index.name, value: index.id }))
  );

  readonly sortOptions = [
    { label: 'Symbol (A-Z)', value: 'SYMBOL_ASC' },
    { label: 'Company (A-Z)', value: 'NAME_ASC' },
    { label: 'Price (High to Low)', value: 'PRICE_DESC' },
    { label: 'Price (Low to High)', value: 'PRICE_ASC' }
  ];

  readonly marketCapOptions = [
    { label: 'Large Cap', value: 'LARGE' },
    { label: 'Mid Cap', value: 'MID' },
    { label: 'Small Cap', value: 'SMALL' }
  ];

  readonly statusOptions = [
    { label: 'Active', value: 'ACTIVE' },
    { label: 'Halted', value: 'HALTED' },
    { label: 'Delisted', value: 'DELISTED' }
  ];

  readonly sectorOptions = computed(() => {
    const sectors = new Set(this.exchangeStocks().map(stock => stock.sector));
    return Array.from(sectors).sort().map(sector => ({
      label: sector.charAt(0) + sector.slice(1).toLowerCase().replace(/_/g, ' '),
      value: sector
    }));
  });

  readonly tableColumns = [
    { key: 'symbol', header: 'Symbol' },
    { key: 'companyName', header: 'Company' },
    { key: 'sector', header: 'Sector' },
    { key: 'currentPrice', header: 'Price', align: 'right' as const },
    { key: 'dayVolume', header: 'Volume', align: 'right' as const },
    { key: 'status', header: 'Status', align: 'center' as const }
  ];

  readonly hasUnsavedFilters = computed(() => {
    const activeRange = this.appliedPriceRange();
    const draftRange = this.draftPriceRange();
    if (activeRange[0] !== draftRange[0] || activeRange[1] !== draftRange[1]) return true;

    const hasArrayDiff = (arr1: string[], arr2: string[]) => {
      if (arr1.length !== arr2.length) return true;
      const sorted1 = [...arr1].sort();
      const sorted2 = [...arr2].sort();
      return sorted1.some((val, index) => val !== sorted2[index]);
    };

    if (hasArrayDiff(this.appliedSectors(), this.draftSectors())) return true;
    if (hasArrayDiff(this.appliedStatuses(), this.draftStatuses())) return true;
    if (hasArrayDiff(this.appliedMarketCapCategories(), this.draftMarketCapCategories())) return true;

    return false;
  });

  readonly hasActiveFilters = computed(() => {
    const pRange = this.appliedPriceRange();
    const minPrice = Math.min(pRange[0], pRange[1]);
    const maxPrice = Math.max(pRange[0], pRange[1]);
    const bounds = this.priceRangeBounds();

    return this.appliedSectors().length > 0 ||
      this.appliedStatuses().length > 0 ||
      this.appliedMarketCapCategories().length > 0 ||
      minPrice > bounds.min ||
      maxPrice < bounds.max;
  });

  readonly filteredAndSortedStocks = computed(() => {
    let result = [...this.exchangeStocks()];

    const query = this.searchQuery().toLowerCase().trim();
    if (query) {
      result = result.filter(stock =>
        stock.symbol.toLowerCase().includes(query) ||
        stock.companyName.toLowerCase().includes(query)
      );
    }

    const pRange = this.appliedPriceRange();
    const minPrice = Math.min(pRange[0], pRange[1]);
    const maxPrice = Math.max(pRange[0], pRange[1]);
    const bounds = this.priceRangeBounds();

    if (minPrice > bounds.min || maxPrice < bounds.max) {
      result = result.filter(stock => stock.currentPrice >= minPrice && stock.currentPrice <= maxPrice);
    }

    const sectors = this.appliedSectors();
    if (sectors.length > 0) {
      result = result.filter(stock => sectors.includes(stock.sector));
    }

    const statuses = this.appliedStatuses();
    if (statuses.length > 0) {
      result = result.filter(stock => statuses.includes(stock.status));
    }

    const marketCaps = this.appliedMarketCapCategories();
    if (marketCaps.length > 0) {
      result = result.filter(stock => marketCaps.includes(stock.marketCapCategory));
    }

    const sort = this.sortBy();
    result.sort((a, b) => {
      switch (sort) {
        case 'PRICE_DESC': return b.currentPrice - a.currentPrice;
        case 'PRICE_ASC': return a.currentPrice - b.currentPrice;
        case 'NAME_ASC': return a.companyName.localeCompare(b.companyName);
        case 'SYMBOL_ASC': return a.symbol.localeCompare(b.symbol);
        default: return 0;
      }
    });

    return result;
  });

  constructor() {
    effect((onCleanup) => {
      const exchangeId = this.selectedExchangeId();

      this._appliedPriceRange.set(null);
      this._draftPriceRange.set(null);
      this.appliedSectors.set([]);
      this.draftSectors.set([]);
      this.appliedStatuses.set([]);
      this.draftStatuses.set([]);
      this.appliedMarketCapCategories.set([]);
      this.draftMarketCapCategories.set([]);

      if (!exchangeId) {
        this.indices.set([]);
        this.selectedIndexId.set(null);
        this.isLoadingIndices.set(false);
        return;
      }

      this.exchangeService.selectedMarketExchangeId?.set(exchangeId);

      const selectedExchange = untracked(() => this.exchanges()).find(exchange => exchange.id === exchangeId);
      if (selectedExchange) {
        const currentParam = this.route.snapshot?.queryParamMap?.get('exchange');
        if (currentParam !== selectedExchange.code) {
          this.router.navigate([], {
            relativeTo: this.route,
            queryParams: { exchange: selectedExchange.code },
            queryParamsHandling: 'merge',
            replaceUrl: true
          });
        }
      }

      this.isLoadingIndices.set(true);
      this.isLoadingChart.set(true);

      const subscription = this.marketIndexService.getIndicesByExchange(exchangeId).subscribe({
        next: (data) => {
          this.indices.set(data);
          this.isLoadingIndices.set(false);
          if (data.length > 0) {
            this.selectedIndexId.set(data[0].id);
          } else {
            this.selectedIndexId.set(null);
            this.isLoadingChart.set(false);
          }
        },
        error: () => {
          this.indices.set([]);
          this.selectedIndexId.set(null);
          this.isLoadingIndices.set(false);
          this.isLoadingChart.set(false);
        }
      });

      onCleanup(() => subscription.unsubscribe());
    });

    effect((onCleanup) => {
      const indexId = this.selectedIndexId();
      const interval = this.selectedInterval();

      if (!indexId) {
        this.indexChartData.set([]);
        if (!untracked(() => this.isLoadingIndices())) {
          this.isLoadingChart.set(false);
        }
        return;
      }

      this.isLoadingChart.set(true);
      const limit = interval === 'ONE_DAY' ? 500 : 200;
      const subscription = this.marketIndexService.getIndexCandles(indexId, interval, limit).subscribe({
        next: (candles) => {
          this.indexChartData.set(candles.map(candle => this.toCandlestickData(candle)));
          this.isLoadingChart.set(false);
        },
        error: () => {
          this.indexChartData.set([]);
          this.isLoadingChart.set(false);
        }
      });

      onCleanup(() => subscription.unsubscribe());
    });

    let lastStockTick = this.marketDataService.latestStockTick();
    effect(() => {
      const tick = this.marketDataService.latestStockTick();
      if (!tick || tick === lastStockTick) return;
      lastStockTick = tick;

      untracked(() => {
        this.rawStocks.update(stocks =>
          stocks.map(stock => stock.id === tick.stockId ? {
            ...stock,
            currentPrice: tick.currentPrice,
            dayVolume: tick.dayVolume,
            marketCap: tick.marketCap > 0 ? tick.marketCap : stock.marketCap
          } : stock)
        );
      });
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

        const liveCandle = tick.candles[this.selectedInterval()];
        if (liveCandle) {
          this.upsertIndexCandle(liveCandle);
        }
      });
    });
  }

  ngOnInit(): void {
    const exchangeParam = this.route.snapshot?.queryParamMap?.get('exchange');

    const currentUsername = this.authService?.currentUser?.()?.username ?? null;
    if (currentUsername && lastMarketUsername && currentUsername !== lastMarketUsername) {
      this.exchangeService.selectedMarketExchangeId?.set(null);
    }
    if (currentUsername) {
      lastMarketUsername = currentUsername;
    }

    const existingAccount = this.tradingAccountService?.tradingAccount?.() ?? null;
    if (!existingAccount) {
      this.tradingAccountService?.loadTradingAccount?.();
    }

    const account$ = existingAccount
      ? of(existingAccount)
      : (this.tradingAccountService?.getTradingAccount
        ? this.tradingAccountService.getTradingAccount().pipe(catchError(() => of(null)))
        : of(null));

    this.isLoadingExchanges.set(true);
    forkJoin({
      exchanges: this.exchangeService.getExchanges(),
      account: account$
    }).subscribe({
      next: ({ exchanges: data, account }) => {
        this.exchanges.set(data);
        if (data.length > 0) {
          const matchedFromQuery = exchangeParam
            ? data.find(exchange =>
              exchange.code.toLowerCase() === exchangeParam.toLowerCase() ||
              exchange.id === exchangeParam
            )
            : undefined;
          const savedExchangeId = this.exchangeService.selectedMarketExchangeId?.() ?? null;
          const matchedFromState = savedExchangeId
            ? data.find(exchange => exchange.id === savedExchangeId)
            : undefined;
          const userBaseCurrency = account?.baseCurrency?.toUpperCase();
          const matchedFromCurrency = userBaseCurrency
            ? data.find(exchange => exchange.currency.toUpperCase() === userBaseCurrency)
            : undefined;
          const initialExchange = matchedFromQuery ?? matchedFromState ?? matchedFromCurrency ?? data[0];
          this.selectedExchangeId.set(initialExchange.id);
        }
        this.isLoadingExchanges.set(false);
      },
      error: () => {
        this.isLoadingExchanges.set(false);
      }
    });

    this.isLoadingStocks.set(true);
    this.stockService.getStocks().subscribe({
      next: (data) => {
        this.rawStocks.set(data);
        this.isLoadingStocks.set(false);
      },
      error: () => {
        this.isLoadingStocks.set(false);
      }
    });
  }

  private upsertIndexCandle(candle: CandleResponse): void {
    const incoming = this.toCandlestickData(candle);
    this.indexChartData.update(existing => {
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

  private toCandlestickData(candle: CandleResponse): CandlestickData {
    return {
      time: candle.time,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close
    };
  }

  onSelectStock(stock: Stock): void {
    this.router.navigate([stock.id], {
      relativeTo: this.route,
      state: { stock }
    });
  }

  openFilterDrawer(): void {
    this.isFilterDrawerOpen.set(true);
  }

  onPriceSliderChange(val: number | [number, number]): void {
    if (Array.isArray(val)) {
      this._draftPriceRange.set([val[0], val[1]]);
    }
  }

  resetDraftFilters(): void {
    this.draftSectors.set([]);
    this.draftStatuses.set([]);
    this.draftMarketCapCategories.set([]);
    this._draftPriceRange.set(null);
  }

  applyFilters(): void {
    this.appliedSectors.set([...this.draftSectors()]);
    this.appliedStatuses.set([...this.draftStatuses()]);
    this.appliedMarketCapCategories.set([...this.draftMarketCapCategories()]);

    const [min, max] = this.draftPriceRange();
    this._appliedPriceRange.set([Math.min(min, max), Math.max(min, max)]);

    this.isFilterDrawerOpen.set(false);
  }
}