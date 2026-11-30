package com.siddharth.tradesim_backend.bot.service;

import com.siddharth.tradesim_backend.stock.model.Stock;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class BotPricingUtil {
    private static final BigDecimal MIN_PRICE = new BigDecimal("0.01");
    private static final BigDecimal ONE_HUNDRED = BigDecimal.valueOf(100);
    private static final BigDecimal BAND_SAFETY_FACTOR = new BigDecimal("0.85");

    private BotPricingUtil() {
    }

    public static BigDecimal clampToPriceBand(Stock stock, BigDecimal candidatePrice) {
        if (candidatePrice == null || candidatePrice.compareTo(MIN_PRICE) < 0) {
            return MIN_PRICE;
        }

        BigDecimal ref = stock.getLastTradedPrice();
        BigDecimal bandPercent = stock.getPriceBandPercent();

        if (ref == null || ref.compareTo(BigDecimal.ZERO) <= 0 || bandPercent == null || bandPercent.compareTo(BigDecimal.ZERO) <= 0) {
            return candidatePrice.setScale(2, RoundingMode.HALF_UP).max(MIN_PRICE);
        }

        BigDecimal safeFraction = bandPercent.multiply(BAND_SAFETY_FACTOR).divide(ONE_HUNDRED, 6, RoundingMode.HALF_UP);
        BigDecimal maxAllowed = ref.multiply(BigDecimal.ONE.add(safeFraction)).setScale(2, RoundingMode.DOWN);
        BigDecimal minAllowed = ref.multiply(BigDecimal.ONE.subtract(safeFraction)).setScale(2, RoundingMode.UP).max(MIN_PRICE);

        BigDecimal rounded = candidatePrice.setScale(2, RoundingMode.HALF_UP);
        if (rounded.compareTo(maxAllowed) > 0) {
            return maxAllowed.max(MIN_PRICE);
        }
        if (rounded.compareTo(minAllowed) < 0) {
            return minAllowed;
        }
        return rounded;
    }
}