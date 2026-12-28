package com.siddharth.tradesim_backend.user.dto;

import java.time.Instant;

public record SettingsLockStatusResponse(
        boolean demoModeActive,
        boolean unlocked,
        Instant unlockedUntil,
        long remainingSeconds
) {
}