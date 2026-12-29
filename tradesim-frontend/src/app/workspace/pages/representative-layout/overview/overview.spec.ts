import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { signal, WritableSignal } from '@angular/core';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { Overview } from './overview';
import { CompanyService } from '../../../../services/company/company-service';
import { StockService } from '../../../../services/stock/stock-service';
import { ExchangeService } from '../../../../services/exchange/exchange-service';
import { MarketDataService } from '../../../../services/market-data/market-data-service';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { StockTickEvent } from '../../../../models/candle';

class ResizeObserverMock {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

describe('Overview', () => {
  let component: Overview;
  let fixture: ComponentFixture<Overview>;
  let latestStockTick: WritableSignal<StockTickEvent | null>;
  let stockServiceMock: any;

  const mockCompany = {
    id: 'cmp-1',
    name: 'Acme Corp',
    code: 'ACME',
    country: 'US',
    status: 'ACTIVE',
    primaryContactId: 'usr-1'
  };

  const mockStock = {
    id: 'stk-1',
    symbol: 'ACME',
    companyName: 'Acme Corp',
    currentPrice: 150,
    sector: 'TECHNOLOGY',
    status: 'ACTIVE',
    dayVolume: 10000,
    marketCap: 15000000,
    marketCapCategory: 'LARGE',
    currency: 'USD',
    exchangeId: 'ex-1'
  };

  const mockExchange = {
    id: 'ex-1',
    name: 'NYSE',
    code: 'NYSE',
    countryCode: 'US',
    timezone: 'EST',
    currency: 'USD',
    marketOpenTime: '09:00',
    marketCloseTime: '16:00',
    status: 'ACTIVE'
  };

  beforeAll(() => {
    vi.stubGlobal('ResizeObserver', ResizeObserverMock);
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
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  beforeEach(async () => {
    latestStockTick = signal<StockTickEvent | null>(null);
    stockServiceMock = {
      getStocks: vi.fn().mockReturnValue(of([mockStock])),
      getStockCandles: vi.fn().mockReturnValue(of([
        { time: '2026-11-30T00:00:00Z', open: 145, high: 151, low: 144, close: 150, volume: 10000 }
      ]))
    };

    await TestBed.configureTestingModule({
      imports: [Overview],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ companyId: 'cmp-1' })),
            parent: { snapshot: { paramMap: convertToParamMap({ companyId: 'cmp-1' }) } }
          }
        },
        {
          provide: CompanyService,
          useValue: {
            getCompany: vi.fn().mockReturnValue(of(mockCompany)),
            getRepresentatives: vi.fn().mockReturnValue(of([]))
          }
        },
        { provide: StockService, useValue: stockServiceMock },
        {
          provide: ExchangeService,
          useValue: {
            getExchanges: vi.fn().mockReturnValue(of([mockExchange]))
          }
        },
        { provide: MarketDataService, useValue: { latestStockTick, latestIndexTick: signal(null) } },
        { provide: ToastService, useValue: { success: vi.fn(), danger: vi.fn() } }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(Overview);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show empty state when fewer than 2 candles exist and render chart once 2+ points exist', () => {
    expect(fixture.debugElement.query(By.css('app-area-chart'))).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Not enough trading history yet.');

    component.chartData.set([
      { time: '2026-11-29T00:00:00Z', value: 146 },
      { time: '2026-11-30T00:00:00Z', value: 150 }
    ]);
    fixture.detectChanges();

    expect(fixture.debugElement.query(By.css('app-area-chart'))).toBeTruthy();
  });

  it('should load real daily candles and update chart on live stock tick', () => {
    expect(stockServiceMock.getStockCandles).toHaveBeenCalledWith('stk-1', 'ONE_DAY', 365);
    expect(component.chartData().length).toBe(1);

    latestStockTick.set({
      stockId: 'stk-1',
      symbol: 'ACME',
      exchangeId: 'ex-1',
      currentPrice: 158,
      dayVolume: 12000,
      marketCap: 15800000,
      candles: {
        ONE_DAY: { time: '2026-11-30T00:00:00Z', open: 145, high: 158, low: 144, close: 158, volume: 12000 }
      }
    });
    fixture.detectChanges();

    expect(component.stock()?.currentPrice).toBe(158);
    expect(component.chartData()[0].value).toBe(158);
  });
});