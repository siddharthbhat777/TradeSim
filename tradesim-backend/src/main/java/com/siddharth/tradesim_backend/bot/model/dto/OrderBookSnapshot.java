package com.siddharth.tradesim_backend.bot.model.dto;

import java.math.BigDecimal;
import java.math.RoundingMode;

public record OrderBookSnapshot(
        BigDecimal bestBid,
        BigDecimal bestAsk,
        int bidCount,
        int askCount,
        BigDecimal referencePrice
) {
    public BigDecimal midPrice() {
        if (bestBid != null && bestAsk != null) {
            return bestBid.add(bestAsk).divide(BigDecimal.valueOf(2), 4, RoundingMode.HALF_UP);
        }
        if (bestBid != null) {
            return bestBid;
        }
        if (bestAsk != null) {
            return bestAsk;
        }
        return referencePrice;
    }

    public boolean needsLiquidity() {
        return bidCount == 0 || askCount == 0;
    }
}