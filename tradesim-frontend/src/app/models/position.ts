export interface PositionResponse {
    stockId: string;
    symbol: string;
    quantity: number;
    lockedQuantity: number;
    averageBuyPrice: number;
    realizedPnl: number;
    unrealizedPnl: number;
}