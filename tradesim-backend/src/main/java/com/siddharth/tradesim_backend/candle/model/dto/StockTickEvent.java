package com.siddharth.tradesim_backend.candle.model.dto;

import com.siddharth.tradesim_backend.candle.enums.CandleInterval;

import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;

public record StockTickEvent(
        UUID stockId,
        String symbol,
        UUID exchangeId,
        BigDecimal currentPrice,
        long dayVolume,
        BigDecimal marketCap,
        Map<CandleInterval, CandleResponse> candles
) {
}