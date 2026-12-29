package com.siddharth.tradesim_backend.user.service;

import com.siddharth.tradesim_backend.auth.enums.OtpPurpose;
import com.siddharth.tradesim_backend.auth.model.User;
import com.siddharth.tradesim_backend.auth.repository.AuthRepository;
import com.siddharth.tradesim_backend.auth.service.OtpService;
import com.siddharth.tradesim_backend.bot.model.BotSimulationConfig;
import com.siddharth.tradesim_backend.bot.repository.BotSimulationConfigRepository;
import com.siddharth.tradesim_backend.user.UserException;
import com.siddharth.tradesim_backend.user.dto.SettingsLockStatusResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DemoSettingsLockServiceTest {

    @Mock
    private BotSimulationConfigRepository configRepository;

    @Mock
    private AuthRepository authRepository;

    @Mock
    private OtpService otpService;

    @Mock
    private Clock clock;

    private DemoSettingsLockService service;
    private Instant baseTime;

    @BeforeEach
    void setUp() {
        baseTime = Instant.parse("2026-12-28T16:00:00Z");
        service = new DemoSettingsLockService(configRepository, authRepository, otpService, clock);
    }

    @Test
    void shouldReturnUnlockedStatusWhenDemoModeIsDisabled() {
        UUID userId = UUID.randomUUID();
        mockDemoMode(false);

        SettingsLockStatusResponse status = service.getStatus(userId);

        assertFalse(status.demoModeActive());
        assertTrue(status.unlocked());
        assertNull(status.unlockedUntil());
        assertEquals(0L, status.remainingSeconds());
        assertDoesNotThrow(() -> service.assertSettingsUnlocked(userId));
    }

    @Test
    void shouldKeepNonDemoUserUnlockedEvenWhenDemoModeIsActive() {
        UUID userId = UUID.randomUUID();
        User realUser = User.builder().id(userId).email("sid@test.com").build();
        mockDemoMode(true);
        when(authRepository.findById(userId)).thenReturn(Optional.of(realUser));

        SettingsLockStatusResponse status = service.getStatus(userId);

        assertFalse(status.demoModeActive());
        assertTrue(status.unlocked());
        assertDoesNotThrow(() -> service.assertSettingsUnlocked(userId));

        UserException ex = assertThrows(UserException.class, () -> service.requestUnlockOtp(userId));
        assertEquals("USER_CONFLICT", ex.getErrorCode());
        verifyNoInteractions(otpService);
    }

    @Test
    void shouldReturnLockedStatusAndThrowOnAssertForDemoAccountWhenDemoModeIsActive() {
        UUID userId = UUID.randomUUID();
        User demoUser = User.builder().id(userId).email("trader1@demo.tradesim.app").build();
        mockDemoMode(true);
        when(authRepository.findById(userId)).thenReturn(Optional.of(demoUser));
        when(clock.instant()).thenReturn(baseTime);

        SettingsLockStatusResponse status = service.getStatus(userId);

        assertTrue(status.demoModeActive());
        assertFalse(status.unlocked());
        assertEquals(0L, status.remainingSeconds());

        UserException ex = assertThrows(UserException.class, () -> service.assertSettingsUnlocked(userId));
        assertEquals("USER_FORBIDDEN", ex.getErrorCode());
    }

    @Test
    void shouldDelegateUnlockOtpToOtpServiceForDemoAccountWhenDemoModeIsActive() {
        UUID userId = UUID.randomUUID();
        User demoUser = User.builder().id(userId).email("trader1@demo.tradesim.app").build();
        mockDemoMode(true);
        when(authRepository.findById(userId)).thenReturn(Optional.of(demoUser));

        service.requestUnlockOtp(userId);

        verify(otpService).generateAndSendOtp("trader1@demo.tradesim.app", OtpPurpose.UNLOCK_SETTINGS);
    }

    @Test
    void shouldRejectUnlockOtpRequestWhenDemoModeIsDisabled() {
        UUID userId = UUID.randomUUID();
        mockDemoMode(false);

        UserException ex = assertThrows(UserException.class, () -> service.requestUnlockOtp(userId));
        assertEquals("USER_CONFLICT", ex.getErrorCode());
        verifyNoInteractions(otpService);
    }

    @Test
    void shouldUnlockForTenMinutesExpireAutomaticallyAndAllowManualRelockForDemoAccount() {
        UUID userId = UUID.randomUUID();
        User demoUser = User.builder().id(userId).email("trader1@demo.tradesim.app").build();
        mockDemoMode(true);
        when(authRepository.findById(userId)).thenReturn(Optional.of(demoUser));
        when(clock.instant()).thenReturn(baseTime);

        SettingsLockStatusResponse unlocked = service.unlockSettings(userId, "123456");

        verify(otpService).verifyOtp("trader1@demo.tradesim.app", "123456", OtpPurpose.UNLOCK_SETTINGS);
        assertTrue(unlocked.demoModeActive());
        assertTrue(unlocked.unlocked());
        assertEquals(600L, unlocked.remainingSeconds());
        assertEquals(baseTime.plusSeconds(600), unlocked.unlockedUntil());
        assertDoesNotThrow(() -> service.assertSettingsUnlocked(userId));

        SettingsLockStatusResponse relocked = service.lockSettings(userId);
        assertTrue(relocked.demoModeActive());
        assertFalse(relocked.unlocked());
        assertThrows(UserException.class, () -> service.assertSettingsUnlocked(userId));

        service.unlockSettings(userId, "654321");
        when(clock.instant()).thenReturn(baseTime.plusSeconds(601));

        SettingsLockStatusResponse expired = service.getStatus(userId);
        assertFalse(expired.unlocked());
        assertThrows(UserException.class, () -> service.assertSettingsUnlocked(userId));
    }

    private void mockDemoMode(boolean enabled) {
        when(configRepository.findByConfigKey(BotSimulationConfig.DEFAULT_KEY))
                .thenReturn(Optional.of(BotSimulationConfig.builder().ignoreMarketHours(enabled).build()));
    }
}