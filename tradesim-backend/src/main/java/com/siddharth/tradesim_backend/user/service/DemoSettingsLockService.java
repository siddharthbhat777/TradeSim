package com.siddharth.tradesim_backend.user.service;

import com.siddharth.tradesim_backend.auth.enums.OtpPurpose;
import com.siddharth.tradesim_backend.auth.model.User;
import com.siddharth.tradesim_backend.auth.repository.AuthRepository;
import com.siddharth.tradesim_backend.auth.service.OtpService;
import com.siddharth.tradesim_backend.bot.model.BotSimulationConfig;
import com.siddharth.tradesim_backend.bot.repository.BotSimulationConfigRepository;
import com.siddharth.tradesim_backend.user.UserException;
import com.siddharth.tradesim_backend.user.dto.SettingsLockStatusResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
public class DemoSettingsLockService {
    private static final Duration UNLOCK_DURATION = Duration.ofMinutes(10);

    private final BotSimulationConfigRepository configRepository;
    private final AuthRepository authRepository;
    private final OtpService otpService;
    private final Clock clock;

    private final Map<UUID, Instant> unlockedUntilByUser = new ConcurrentHashMap<>();

    @Transactional(readOnly = true)
    public boolean isDemoModeActive() {
        return configRepository.findByConfigKey(BotSimulationConfig.DEFAULT_KEY)
                .map(BotSimulationConfig::isIgnoreMarketHours)
                .orElse(true);
    }

    @Transactional(readOnly = true)
    public SettingsLockStatusResponse getStatus(UUID userId) {
        if (!isLockApplicableToUser(userId)) {
            return new SettingsLockStatusResponse(false, true, null, 0L);
        }

        Instant now = clock.instant();
        Instant unlockedUntil = unlockedUntilByUser.get(userId);
        if (unlockedUntil == null || !unlockedUntil.isAfter(now)) {
            unlockedUntilByUser.remove(userId);
            return new SettingsLockStatusResponse(true, false, null, 0L);
        }

        long remainingSeconds = Math.max(1L, Duration.between(now, unlockedUntil).getSeconds());
        return new SettingsLockStatusResponse(true, true, unlockedUntil, remainingSeconds);
    }

    @Transactional(readOnly = true)
    public void assertSettingsUnlocked(UUID userId) {
        if (!isLockApplicableToUser(userId)) {
            return;
        }

        Instant now = clock.instant();
        Instant unlockedUntil = unlockedUntilByUser.get(userId);
        if (unlockedUntil == null || !unlockedUntil.isAfter(now)) {
            unlockedUntilByUser.remove(userId);
            throw UserException.forbidden("Settings are locked for demo accounts in Demo Mode. Register with a real email address to edit account settings.");
        }
    }

    @Transactional
    public void requestUnlockOtp(UUID userId) {
        if (!isDemoModeActive()) {
            throw UserException.conflict("Demo Mode is not active. Account settings are already unlocked.");
        }

        User user = authRepository.findById(userId)
                .orElseThrow(() -> UserException.notFound("User not found"));

        if (!OtpService.isDemoEmail(user.getEmail())) {
            throw UserException.conflict("Account settings are already unlocked for this account.");
        }

        otpService.generateAndSendOtp(user.getEmail(), OtpPurpose.UNLOCK_SETTINGS);
    }

    @Transactional
    public SettingsLockStatusResponse unlockSettings(UUID userId, String otp) {
        if (!isDemoModeActive()) {
            return new SettingsLockStatusResponse(false, true, null, 0L);
        }

        User user = authRepository.findById(userId)
                .orElseThrow(() -> UserException.notFound("User not found"));

        if (!OtpService.isDemoEmail(user.getEmail())) {
            return new SettingsLockStatusResponse(false, true, null, 0L);
        }

        otpService.verifyOtp(user.getEmail(), otp, OtpPurpose.UNLOCK_SETTINGS);

        Instant now = clock.instant();
        Instant unlockedUntil = now.plus(UNLOCK_DURATION);
        unlockedUntilByUser.put(userId, unlockedUntil);

        long remainingSeconds = Math.max(1L, Duration.between(now, unlockedUntil).getSeconds());
        return new SettingsLockStatusResponse(true, true, unlockedUntil, remainingSeconds);
    }

    @Transactional(readOnly = true)
    public SettingsLockStatusResponse lockSettings(UUID userId) {
        unlockedUntilByUser.remove(userId);
        return getStatus(userId);
    }

    private boolean isLockApplicableToUser(UUID userId) {
        if (!isDemoModeActive()) {
            return false;
        }
        return authRepository.findById(userId)
                .map(user -> OtpService.isDemoEmail(user.getEmail()))
                .orElse(false);
    }
}