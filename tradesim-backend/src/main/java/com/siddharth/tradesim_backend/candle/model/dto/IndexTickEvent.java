package com.siddharth.tradesim_backend.candle.model.dto;

import com.siddharth.tradesim_backend.candle.enums.CandleInterval;

import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;

public record IndexTickEvent(
        UUID indexId,
        String symbol,
        UUID exchangeId,
        BigDecimal currentValue,
        BigDecimal change,
        BigDecimal changePercent,
        BigDecimal dayOpen,
        BigDecimal dayHigh,
        BigDecimal dayLow,
        BigDecimal previousClose,
        Map<CandleInterval, CandleResponse> candles
) {
}