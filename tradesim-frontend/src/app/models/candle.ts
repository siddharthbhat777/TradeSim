export type CandleInterval = 'ONE_MINUTE' | 'FIVE_MINUTES' | 'FIFTEEN_MINUTES' | 'ONE_HOUR' | 'ONE_DAY';

export interface CandleResponse {
    time: string;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
}

export interface StockTickEvent {
    stockId: string;
    symbol: string;
    exchangeId: string;
    currentPrice: number;
    dayVolume: number;
    marketCap: number;
    candles: Partial<Record<CandleInterval, CandleResponse>>;
}

export interface IndexTickEvent {
    indexId: string;
    symbol: string;
    exchangeId: string;
    currentValue: number;
    change: number;
    changePercent: number;
    dayOpen: number | null;
    dayHigh: number | null;
    dayLow: number | null;
    previousClose: number | null;
    candles: Partial<Record<CandleInterval, CandleResponse>>;
}