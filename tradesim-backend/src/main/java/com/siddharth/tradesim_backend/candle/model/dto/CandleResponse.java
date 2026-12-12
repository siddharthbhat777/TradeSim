package com.siddharth.tradesim_backend.candle.model.dto;

import java.math.BigDecimal;
import java.time.Instant;

public record CandleResponse(
        Instant time,
        BigDecimal open,
        BigDecimal high,
        BigDecimal low,
        BigDecimal close,
        long volume
) {
}