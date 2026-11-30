import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal, WritableSignal } from '@angular/core';
import { Market } from './market';
import { ExchangeService } from '../../../services/exchange/exchange-service';
import { MarketIndexService } from '../../../services/market-index/market-index-service';
import { StockService } from '../../../services/stock/stock-service';
import { MarketDataService } from '../../../services/market-data/market-data-service';
import { IndexTickEvent, StockTickEvent } from '../../../models/candle';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';
import { describe, it, expect, beforeEach, vi } from 'vitest';

class ResizeObserverMock {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

describe('Market', () => {
  let component: Market;
  let fixture: ComponentFixture<Market>;
  let exchangeServiceSpy: any;
  let marketIndexServiceSpy: any;
  let stockServiceSpy: any;
  let routerSpy: any;
  let routeSpy: any;
  let latestStockTick: WritableSignal<StockTickEvent | null>;
  let latestIndexTick: WritableSignal<IndexTickEvent | null>;

  beforeEach(async () => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation(query => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
    vi.stubGlobal('ResizeObserver', ResizeObserverMock);

    latestStockTick = signal<StockTickEvent | null>(null);
    latestIndexTick = signal<IndexTickEvent | null>(null);

    exchangeServiceSpy = {
      getExchanges: vi.fn().mockReturnValue(of([
        { id: 'ex-1', name: 'NASDAQ', code: 'NDX', countryCode: 'US', timezone: 'America/New_York', currency: 'USD', marketOpenTime: '09:30', marketCloseTime: '16:00', status: 'ACTIVE' }
      ])),
      getMarketClock: vi.fn().mockReturnValue(of({
        currentInstant: '2026-08-31T10:00:00Z', timezone: 'America/New_York', marketOpenNow: true
      }))
    };

    marketIndexServiceSpy = {
      getIndicesByExchange: vi.fn().mockReturnValue(of([
        { id: 'idx-1', name: 'TradeSim Benchmark 50', symbol: 'TS50', exchangeId: 'ex-1', baseValue: 1000, currentValue: 1000, change: 0, changePercent: 0, dayOpen: 1000, dayHigh: 1000, dayLow: 1000, previousClose: 1000 }
      ])),
      getIndexCandles: vi.fn().mockReturnValue(of([
        { time: '2026-11-30T00:00:00Z', open: 995, high: 1005, low: 990, close: 1000, volume: 0 }
      ]))
    };

    stockServiceSpy = {
      getStocks: vi.fn().mockReturnValue(of([
        { id: 's-1', symbol: 'AAPL', companyName: 'Apple Inc', currentPrice: 150, sector: 'TECHNOLOGY', status: 'ACTIVE', dayVolume: 100, marketCap: 10000000000, marketCapCategory: 'LARGE', currency: 'USD', exchangeId: 'ex-1' },
        { id: 's-2', symbol: 'TSLA', companyName: 'Tesla Motors', currentPrice: 250, sector: 'AUTOMOTIVE', status: 'ACTIVE', dayVolume: 200, marketCap: 15000000000, marketCapCategory: 'LARGE', currency: 'USD', exchangeId: 'ex-1' }
      ]))
    };

    routerSpy = {
      navigate: vi.fn()
    };

    routeSpy = {
      snapshot: { queryParamMap: { get: vi.fn().mockReturnValue(null) } },
      queryParamMap: of({ get: vi.fn().mockReturnValue(null) })
    };

    await TestBed.configureTestingModule({
      imports: [Market],
      providers: [
        { provide: ExchangeService, useValue: exchangeServiceSpy },
        { provide: MarketIndexService, useValue: marketIndexServiceSpy },
        { provide: StockService, useValue: stockServiceSpy },
        { provide: MarketDataService, useValue: { latestStockTick, latestIndexTick } },
        { provide: Router, useValue: routerSpy },
        { provide: ActivatedRoute, useValue: routeSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(Market);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load real index candles and update stocks and index chart from live signals', () => {
    expect(marketIndexServiceSpy.getIndexCandles).toHaveBeenCalledWith('idx-1', 'ONE_DAY', 500);
    expect(component.indexChartData().length).toBe(1);

    latestStockTick.set({
      stockId: 's-1',
      symbol: 'AAPL',
      exchangeId: 'ex-1',
      currentPrice: 162,
      dayVolume: 450,
      marketCap: 16200000000,
      candles: {}
    });

    latestIndexTick.set({
      indexId: 'idx-1',
      symbol: 'TS50',
      exchangeId: 'ex-1',
      currentValue: 1015,
      change: 15,
      changePercent: 1.5,
      dayOpen: 995,
      dayHigh: 1015,
      dayLow: 990,
      previousClose: 1000,
      candles: {
        ONE_DAY: { time: '2026-11-30T00:00:00Z', open: 995, high: 1015, low: 990, close: 1015, volume: 0 }
      }
    });

    fixture.detectChanges();

    expect(component.rawStocks().find(s => s.id === 's-1')?.currentPrice).toBe(162);
    expect(component.indexChartData()[0].close).toBe(1015);
  });

  it('should navigate to stock details on row click', () => {
    const mockStock = { id: 's-1', symbol: 'AAPL', companyName: 'Apple Inc', currentPrice: 150, sector: 'TECHNOLOGY', status: 'ACTIVE', dayVolume: 100, marketCap: 10000000000, marketCapCategory: 'LARGE', currency: 'USD', exchangeId: 'ex-1' } as any;
    component.onSelectStock(mockStock);
    expect(routerSpy.navigate).toHaveBeenCalledWith(['s-1'], {
      relativeTo: routeSpy,
      state: { stock: mockStock }
    });
  });
});