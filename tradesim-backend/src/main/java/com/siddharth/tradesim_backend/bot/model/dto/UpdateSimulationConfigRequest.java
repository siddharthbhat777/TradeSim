package com.siddharth.tradesim_backend.bot.model.dto;

import com.siddharth.tradesim_backend.bot.enums.MarketRegime;
import com.siddharth.tradesim_backend.bot.enums.VisibilityMode;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

import java.math.BigDecimal;

public record UpdateSimulationConfigRequest(
        VisibilityMode visibilityMode,

        Boolean tradingBotsEnabled,

        Boolean corporateBotsEnabled,

        Boolean ignoreMarketHours,

        @Min(value = 1, message = "Tick interval must be at least 1 second")
        @Max(value = 60, message = "Tick interval must not exceed 60 seconds")
        Integer tickIntervalSeconds,

        @DecimalMin(value = "0.10", message = "Volatility multiplier must be at least 0.10")
        @DecimalMax(value = "5.00", message = "Volatility multiplier must not exceed 5.00")
        BigDecimal volatilityMultiplier,

        MarketRegime marketRegime
) {
}