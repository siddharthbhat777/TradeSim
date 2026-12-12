import { ComponentFixture, TestBed } from '@angular/core/testing';
import { StockDetails } from './stock-details';
import { OrderService } from '../../../../services/order/order-service';
import { WalletService } from '../../../../services/wallet/wallet-service';
import { PositionService } from '../../../../services/position/position-service';
import { TradingAccountService } from '../../../../services/trading-account/trading-account-service';
import { ForexService } from '../../../../services/forex/forex-service';
import { StockService } from '../../../../services/stock/stock-service';
import { NotificationService } from '../../../../services/notification/notification-service';
import { MarketDataService } from '../../../../services/market-data/market-data-service';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { ActivatedRoute } from '@angular/router';
import { of, Subject } from 'rxjs';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { signal, WritableSignal } from '@angular/core';
import { Stock } from '../../../../models/stock';
import { StockTickEvent } from '../../../../models/candle';
import { AppNotification } from '../../../../models/notification';
import { OrderTicketPayload } from './order-ticket/order-ticket';

class ResizeObserverMock {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

describe('StockDetails', () => {
  let component: StockDetails;
  let fixture: ComponentFixture<StockDetails>;
  let orderServiceSpy: any;
  let walletServiceSpy: any;
  let positionServiceSpy: any;
  let tradingAccountServiceSpy: any;
  let forexServiceSpy: any;
  let stockServiceSpy: any;
  let toastServiceSpy: any;
  let notificationEvents$: Subject<AppNotification>;
  let latestStockTick: WritableSignal<StockTickEvent | null>;

  const mockStock: Stock = {
    id: 's-1',
    symbol: 'AAPL',
    companyName: 'Apple Inc',
    currentPrice: 150,
    sector: 'TECHNOLOGY',
    status: 'ACTIVE',
    dayVolume: 1000,
    marketCap: 1000000,
    marketCapCategory: 'LARGE',
    currency: 'USD',
    exchangeId: 'ex-1'
  };

  const dummyPayload: OrderTicketPayload = {
    orderSide: 'BUY',
    orderType: 'MARKET',
    timeInForce: 'DAY',
    orderQuantity: 5,
    limitPrice: null,
    fundingCurrency: 'USD'
  };

  beforeEach(async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockImplementation(query => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })));

    vi.stubGlobal('ResizeObserver', ResizeObserverMock);

    notificationEvents$ = new Subject<AppNotification>();
    latestStockTick = signal<StockTickEvent | null>(null);

    orderServiceSpy = {
      createOrder: vi.fn().mockReturnValue(of({})),
      estimateOrder: vi.fn().mockReturnValue(of({
        subtotalInFundingCurrency: 150,
        safetyBufferInFundingCurrency: 0,
        fxFee: 1.5,
        finalTotal: 151.5,
        hasFunds: true,
        fundingCurrency: 'USD'
      }))
    };

    walletServiceSpy = {
      wallet: signal({
        multiCurrencyStatus: 'APPROVED',
        buckets: [{ currency: 'USD', availableBalance: 1000 }]
      }),
      loadWallet: vi.fn()
    };

    positionServiceSpy = {
      positions: signal([
        {
          stockId: 's-1',
          symbol: 'AAPL',
          quantity: 10,
          lockedQuantity: 3,
          averageBuyPrice: 140,
          realizedPnl: 0,
          unrealizedPnl: 100
        }
      ]),
      loadPositions: vi.fn()
    };

    tradingAccountServiceSpy = {
      tradingAccount: signal({
        baseCurrency: 'USD'
      }),
      loadTradingAccount: vi.fn()
    };

    forexServiceSpy = {
      getSupportedCurrencies: vi.fn().mockReturnValue(of(['USD', 'EUR']))
    };

    stockServiceSpy = {
      getStock: vi.fn().mockReturnValue(of(mockStock)),
      getStockCandles: vi.fn().mockReturnValue(of([
        { time: '2026-11-30T00:00:00Z', open: 148, high: 152, low: 147, close: 150, volume: 1000 }
      ]))
    };

    toastServiceSpy = {
      success: vi.fn(),
      danger: vi.fn()
    };

    await TestBed.configureTestingModule({
      imports: [StockDetails],
      providers: [
        { provide: OrderService, useValue: orderServiceSpy },
        { provide: WalletService, useValue: walletServiceSpy },
        { provide: PositionService, useValue: positionServiceSpy },
        { provide: TradingAccountService, useValue: tradingAccountServiceSpy },
        { provide: ForexService, useValue: forexServiceSpy },
        { provide: StockService, useValue: stockServiceSpy },
        { provide: NotificationService, useValue: { notificationEvents$ } },
        { provide: MarketDataService, useValue: { latestStockTick, latestIndexTick: signal(null) } },
        { provide: ToastService, useValue: toastServiceSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: { get: () => 's-1' } }
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(StockDetails);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load real candles and update live price and candle on stock tick signal', () => {
    expect(stockServiceSpy.getStockCandles).toHaveBeenCalledWith('s-1', 'ONE_DAY', 500);
    expect(component.chartData().length).toBe(1);

    latestStockTick.set({
      stockId: 's-1',
      symbol: 'AAPL',
      exchangeId: 'ex-1',
      currentPrice: 155,
      dayVolume: 1500,
      marketCap: 1550000,
      candles: {
        ONE_DAY: { time: '2026-11-30T00:00:00Z', open: 148, high: 155, low: 147, close: 155, volume: 1500 }
      }
    });
    fixture.detectChanges();

    expect(component.stock()?.currentPrice).toBe(155);
    expect(component.stock()?.dayVolume).toBe(1500);
    expect(component.chartData()[0].close).toBe(155);
    expect(stockServiceSpy.getStockCandles).toHaveBeenCalledTimes(1);
  });

  it('should compute unlocked available shares from position', () => {
    expect(positionServiceSpy.loadPositions).toHaveBeenCalled();
    expect(component.availableShares()).toBe(7);
  });

  it('should refresh positions and wallet on relevant notifications', () => {
    positionServiceSpy.loadPositions.mockClear();
    walletServiceSpy.loadWallet.mockClear();

    notificationEvents$.next({
      id: 'n-1',
      message: 'Filled',
      referenceId: 'o-1',
      actionUrl: '/app/order',
      type: 'ORDER_FILLED',
      isRead: false,
      createdAt: '2026-11-28T00:00:00Z'
    });

    expect(positionServiceSpy.loadPositions).toHaveBeenCalledTimes(1);
    expect(walletServiceSpy.loadWallet).toHaveBeenCalledTimes(1);
  });

  it('should call OrderService and show review modal on reviewOrder', () => {
    component.onReviewOrder(dummyPayload);

    expect(orderServiceSpy.estimateOrder).toHaveBeenCalledWith({
      stockId: 's-1',
      quantity: 5,
      side: 'BUY',
      orderType: 'MARKET',
      timeInForce: 'DAY',
      limitPrice: null,
      fundingCurrency: 'USD'
    });
    expect(component.showReviewModal()).toBe(true);
    expect(component.activeOrderPayload()).toEqual(dummyPayload);
  });

  it('should place order, reload wallet and positions, and show success drawer on executeOrder', () => {
    positionServiceSpy.loadPositions.mockClear();
    component.activeOrderPayload.set(dummyPayload);
    component.onExecuteOrder();

    expect(orderServiceSpy.createOrder).toHaveBeenCalledWith({
      stockId: 's-1',
      quantity: 5,
      side: 'BUY',
      orderType: 'MARKET',
      timeInForce: 'DAY',
      limitPrice: null,
      fundingCurrency: 'USD'
    });
    expect(component.showReviewModal()).toBe(false);
    expect(component.showSuccessDrawer()).toBe(true);
    expect(walletServiceSpy.loadWallet).toHaveBeenCalled();
    expect(positionServiceSpy.loadPositions).toHaveBeenCalled();
  });

  it('should set mode and open fund manager modal on onOpenDeposit', () => {
    walletServiceSpy.wallet.set({
      buckets: [{ currency: 'USD', availableBalance: 1000 }]
    });

    component.onOpenDeposit('EUR');

    expect(component.fundTargetCurrency()).toBe('EUR');
    expect(component.fundManagerMode()).toBe('convert');
    expect(component.showFundModal()).toBe(true);
  });
});