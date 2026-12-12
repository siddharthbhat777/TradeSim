import { TestBed } from '@angular/core/testing';
import { Observable } from 'rxjs';
import { RxStomp } from '@stomp/rx-stomp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MarketDataService } from './market-data-service';
import { AuthService } from '../auth/auth-service';
import { IndexTickEvent, StockTickEvent } from '../../models/candle';

describe('MarketDataService', () => {
  let service: MarketDataService;
  let authServiceMock: { getAccessToken: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    authServiceMock = {
      getAccessToken: vi.fn().mockReturnValue('mock-token')
    };

    TestBed.configureTestingModule({
      providers: [
        MarketDataService,
        { provide: AuthService, useValue: authServiceMock }
      ]
    });

    service = TestBed.inject(MarketDataService);
  });

  afterEach(() => {
    service.disconnect();
    vi.restoreAllMocks();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should not connect when access token is missing', () => {
    authServiceMock.getAccessToken.mockReturnValue(null);
    const activateSpy = vi.spyOn(RxStomp.prototype, 'activate').mockImplementation(() => { });

    service.connect();

    expect(activateSpy).not.toHaveBeenCalled();
  });

  it('should update latestStockTick and latestIndexTick signals from stomp topics', () => {
    let emitStock!: (msg: { body: string }) => void;
    let emitIndex!: (msg: { body: string }) => void;

    vi.spyOn(RxStomp.prototype, 'configure').mockImplementation(() => { });
    vi.spyOn(RxStomp.prototype, 'activate').mockImplementation(() => { });
    vi.spyOn(RxStomp.prototype, 'deactivate').mockResolvedValue(undefined);
    vi.spyOn(RxStomp.prototype, 'watch').mockImplementation((destination: string) => {
      if (destination === '/topic/market-ticks') {
        return new Observable(subscriber => {
          emitStock = (msg) => subscriber.next(msg);
        }) as any;
      }
      return new Observable(subscriber => {
        emitIndex = (msg) => subscriber.next(msg);
      }) as any;
    });

    service.connect();

    const stockTick: StockTickEvent = {
      stockId: 'stk-1',
      symbol: 'AAPL',
      exchangeId: 'ex-1',
      currentPrice: 155,
      dayVolume: 1200,
      marketCap: 1550000,
      candles: {}
    };

    const indexTick: IndexTickEvent = {
      indexId: 'idx-1',
      symbol: 'SPX',
      exchangeId: 'ex-1',
      currentValue: 5510,
      change: 10,
      changePercent: 0.18,
      dayOpen: 5500,
      dayHigh: 5515,
      dayLow: 5495,
      previousClose: 5500,
      candles: {}
    };

    emitStock({ body: JSON.stringify(stockTick) });
    emitIndex({ body: JSON.stringify(indexTick) });

    expect(service.latestStockTick()).toEqual(stockTick);
    expect(service.latestIndexTick()).toEqual(indexTick);
  });

  it('should reset signals and deactivate client on disconnect', () => {
    vi.spyOn(RxStomp.prototype, 'configure').mockImplementation(() => { });
    vi.spyOn(RxStomp.prototype, 'activate').mockImplementation(() => { });
    vi.spyOn(RxStomp.prototype, 'watch').mockReturnValue(new Observable() as any);
    const deactivateSpy = vi.spyOn(RxStomp.prototype, 'deactivate').mockResolvedValue(undefined);

    service.connect();
    service.disconnect();

    expect(deactivateSpy).toHaveBeenCalled();
    expect(service.latestStockTick()).toBeNull();
    expect(service.latestIndexTick()).toBeNull();
  });
});