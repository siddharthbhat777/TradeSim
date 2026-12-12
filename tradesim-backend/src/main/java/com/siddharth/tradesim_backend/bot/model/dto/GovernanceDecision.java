package com.siddharth.tradesim_backend.bot.model.dto;

public record GovernanceDecision(
        boolean approved,
        String rejectionReason
) {
    public static GovernanceDecision approve() {
        return new GovernanceDecision(true, null);
    }

    public static GovernanceDecision reject(String reason) {
        return new GovernanceDecision(false, reason);
    }
}