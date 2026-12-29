package com.siddharth.tradesim_backend.auth.service;

import com.siddharth.tradesim_backend.auth.AuthException;
import com.siddharth.tradesim_backend.auth.enums.OtpPurpose;
import com.siddharth.tradesim_backend.auth.model.OtpToken;
import com.siddharth.tradesim_backend.auth.repository.OtpTokenRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OtpServiceTest {

    @Mock
    private OtpTokenRepository otpTokenRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private EmailService emailService;

    private OtpService otpService;

    @BeforeEach
    void setUp() {
        otpService = new OtpService(otpTokenRepository, passwordEncoder, emailService);
    }

    @Test
    void shouldRejectOtpGenerationAndVerificationForDemoAndBotEmails() {
        AuthException demoSendEx = assertThrows(
                AuthException.class,
                () -> otpService.generateAndSendOtp("trader1@demo.tradesim.app", OtpPurpose.FORGOT_PASSWORD)
        );
        assertEquals("AUTH_FORBIDDEN", demoSendEx.getErrorCode());
        assertTrue(demoSendEx.getMessage().contains("demo accounts"));

        AuthException botSendEx = assertThrows(
                AuthException.class,
                () -> otpService.generateAndSendOtp("bot_user@agents.tradesim.bot", OtpPurpose.FORGOT_PASSWORD)
        );
        assertEquals("AUTH_FORBIDDEN", botSendEx.getErrorCode());

        AuthException demoVerifyEx = assertThrows(
                AuthException.class,
                () -> otpService.verifyOtp("TRADER1@DEMO.TRADESIM.APP", "123456", OtpPurpose.UNLOCK_SETTINGS)
        );
        assertEquals("AUTH_FORBIDDEN", demoVerifyEx.getErrorCode());

        verifyNoInteractions(otpTokenRepository, passwordEncoder, emailService);
    }

    @Test
    void shouldGenerateSaveAndSendUnlockSettingsOtp() {
        when(otpTokenRepository.findByEmailAndPurposeAndUsedFalseOrderByCreatedAtDesc("sid@test.com", OtpPurpose.UNLOCK_SETTINGS))
                .thenReturn(List.of());
        when(passwordEncoder.encode(anyString())).thenReturn("hashed-otp");

        otpService.generateAndSendOtp("sid@test.com", OtpPurpose.UNLOCK_SETTINGS);

        ArgumentCaptor<OtpToken> tokenCaptor = ArgumentCaptor.forClass(OtpToken.class);
        verify(otpTokenRepository).saveAndFlush(tokenCaptor.capture());

        OtpToken saved = tokenCaptor.getValue();
        assertEquals("sid@test.com", saved.getEmail());
        assertEquals(OtpPurpose.UNLOCK_SETTINGS, saved.getPurpose());
        assertEquals("hashed-otp", saved.getOtpHash());
        assertFalse(saved.isUsed());

        verify(emailService).sendOtpEmail(
                eq("sid@test.com"),
                matches("\\d{6}"),
                eq("TradeSim - Unlock Account Settings (Demo Mode)")
        );
    }

    @Test
    void shouldRejectOtpRequestWithinCooldownWindow() {
        OtpToken recentToken = OtpToken.builder()
                .email("sid@test.com")
                .purpose(OtpPurpose.REGISTRATION)
                .expiresAt(Instant.now().plusSeconds(110))
                .used(false)
                .build();
        recentToken.setCreatedAt(Instant.now().minusSeconds(10));

        when(otpTokenRepository.findByEmailAndPurposeAndUsedFalseOrderByCreatedAtDesc("sid@test.com", OtpPurpose.REGISTRATION))
                .thenReturn(List.of(recentToken));

        AuthException ex = assertThrows(
                AuthException.class,
                () -> otpService.generateAndSendOtp("sid@test.com", OtpPurpose.REGISTRATION)
        );

        assertEquals("AUTH_TOO_MANY_REQUESTS", ex.getErrorCode());
        assertTrue(ex.getMessage().contains("Please wait"));
        verify(otpTokenRepository, never()).saveAndFlush(any());
        verifyNoInteractions(emailService);
    }

    @Test
    void shouldAllowOtpRequestAfterCooldownWindowExpires() {
        OtpToken olderToken = OtpToken.builder()
                .email("sid@test.com")
                .purpose(OtpPurpose.FORGOT_PASSWORD)
                .expiresAt(Instant.now().plusSeconds(50))
                .used(false)
                .build();
        olderToken.setCreatedAt(Instant.now().minusSeconds(65));

        when(otpTokenRepository.findByEmailAndPurposeAndUsedFalseOrderByCreatedAtDesc("sid@test.com", OtpPurpose.FORGOT_PASSWORD))
                .thenReturn(List.of(olderToken));
        when(passwordEncoder.encode(anyString())).thenReturn("hashed-otp");

        otpService.generateAndSendOtp("sid@test.com", OtpPurpose.FORGOT_PASSWORD);

        verify(otpTokenRepository).saveAndFlush(any(OtpToken.class));
        verify(emailService).sendOtpEmail(
                eq("sid@test.com"),
                matches("\\d{6}"),
                eq("TradeSim - Password Reset Request")
        );
    }

    @Test
    void shouldVerifyValidOtpAndMarkAsUsed() {
        OtpToken token = OtpToken.builder()
                .email("sid@test.com")
                .otpHash("hashed-otp")
                .purpose(OtpPurpose.UNLOCK_SETTINGS)
                .expiresAt(Instant.now().plusSeconds(90))
                .used(false)
                .build();

        when(otpTokenRepository.findByEmailAndPurposeAndUsedFalseOrderByCreatedAtDesc("sid@test.com", OtpPurpose.UNLOCK_SETTINGS))
                .thenReturn(List.of(token));
        when(passwordEncoder.matches("123456", "hashed-otp")).thenReturn(true);

        otpService.verifyOtp("sid@test.com", "123456", OtpPurpose.UNLOCK_SETTINGS);

        assertTrue(token.isUsed());
        verify(otpTokenRepository).save(token);
    }

    @Test
    void shouldRejectExpiredOtp() {
        OtpToken expiredToken = OtpToken.builder()
                .email("sid@test.com")
                .otpHash("hashed-otp")
                .purpose(OtpPurpose.UNLOCK_SETTINGS)
                .expiresAt(Instant.now().minusSeconds(5))
                .used(false)
                .build();

        when(otpTokenRepository.findByEmailAndPurposeAndUsedFalseOrderByCreatedAtDesc("sid@test.com", OtpPurpose.UNLOCK_SETTINGS))
                .thenReturn(List.of(expiredToken));

        AuthException ex = assertThrows(
                AuthException.class,
                () -> otpService.verifyOtp("sid@test.com", "123456", OtpPurpose.UNLOCK_SETTINGS)
        );

        assertEquals("OTP has expired", ex.getMessage());
        verify(otpTokenRepository, never()).save(any());
    }
}