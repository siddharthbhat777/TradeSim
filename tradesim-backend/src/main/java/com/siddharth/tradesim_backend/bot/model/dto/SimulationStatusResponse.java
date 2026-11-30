package com.siddharth.tradesim_backend.bot.model.dto;

import com.siddharth.tradesim_backend.bot.enums.MarketRegime;
import com.siddharth.tradesim_backend.bot.enums.VisibilityMode;

import java.math.BigDecimal;

public record SimulationStatusResponse(
        VisibilityMode visibilityMode,
        boolean tradingBotsEnabled,
        boolean corporateBotsEnabled,
        boolean ignoreMarketHours,
        int tickIntervalSeconds,
        BigDecimal volatilityMultiplier,
        MarketRegime marketRegime,
        long totalBots,
        long marketMakerCount,
        long trendFollowerCount,
        long meanReverterCount,
        long retailNoiseCount,
        long corporateBotCount,
        long activeBotOrders
) {
}