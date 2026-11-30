package com.siddharth.tradesim_backend.bot.model.dto;

public record BotAccountSnapshot(
        String fundingCurrency,
        int totalShares,
        int availableShares
) {
}