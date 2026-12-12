package com.siddharth.tradesim_backend.bot.model.dto;

import com.siddharth.tradesim_backend.stock.enums.Sector;

import java.math.BigDecimal;

public record CatalogCompanyTemplate(
        String name,
        String code,
        String symbol,
        String country,
        String exchangeCode,
        Sector sector,
        BigDecimal minReferencePrice,
        BigDecimal maxReferencePrice,
        int totalShares
) {
}