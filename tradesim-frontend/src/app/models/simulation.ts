export type VisibilityMode = 'ALL' | 'HUMANS_ONLY' | 'BOTS_ONLY';

export type MarketRegime = 'NORMAL' | 'BULL_RUN' | 'FLASH_CRASH' | 'HIGH_VOLATILITY';

export interface SimulationStatusResponse {
    visibilityMode: VisibilityMode;
    tradingBotsEnabled: boolean;
    corporateBotsEnabled: boolean;
    ignoreMarketHours: boolean;
    tickIntervalSeconds: number;
    volatilityMultiplier: number;
    marketRegime: MarketRegime;
    totalBots: number;
    marketMakerCount: number;
    trendFollowerCount: number;
    meanReverterCount: number;
    retailNoiseCount: number;
    corporateBotCount: number;
    activeBotOrders: number;
}

export interface UpdateSimulationConfigRequest {
    visibilityMode?: VisibilityMode;
    tradingBotsEnabled?: boolean;
    corporateBotsEnabled?: boolean;
    ignoreMarketHours?: boolean;
    tickIntervalSeconds?: number;
    volatilityMultiplier?: number;
    marketRegime?: MarketRegime;
}