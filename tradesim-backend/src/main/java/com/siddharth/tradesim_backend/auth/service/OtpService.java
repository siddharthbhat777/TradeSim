package com.siddharth.tradesim_backend.auth.service;

import com.siddharth.tradesim_backend.auth.AuthException;
import com.siddharth.tradesim_backend.auth.enums.OtpPurpose;
import com.siddharth.tradesim_backend.auth.model.OtpToken;
import com.siddharth.tradesim_backend.auth.repository.OtpTokenRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class OtpService {
    public static final String DEMO_EMAIL_DOMAIN = "@demo.tradesim.app";
    private static final String BOT_EMAIL_DOMAIN = "@agents.tradesim.bot";
    private static final String DEMO_OTP_BLOCKED_MESSAGE =
            "OTP cannot be sent to demo accounts. Please register with a real email address to test OTP verification.";

    private final OtpTokenRepository otpTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final EmailService emailService;

    private static final int OTP_EXPIRATION_MINUTES = 2;
    private static final long OTP_RESEND_COOLDOWN_SECONDS = 60;
    private static final SecureRandom secureRandom = new SecureRandom();

    public static boolean isDemoEmail(String email) {
        if (email == null) {
            return false;
        }
        return email.trim().toLowerCase(Locale.ROOT).endsWith(DEMO_EMAIL_DOMAIN);
    }

    private static boolean isRestrictedOtpEmail(String email) {
        if (email == null) {
            return false;
        }
        String normalized = email.trim().toLowerCase(Locale.ROOT);
        return normalized.endsWith(DEMO_EMAIL_DOMAIN) || normalized.endsWith(BOT_EMAIL_DOMAIN);
    }

    @Transactional
    public void generateAndSendOtp(String email, OtpPurpose purpose) {
        if (isRestrictedOtpEmail(email)) {
            throw AuthException.forbidden(DEMO_OTP_BLOCKED_MESSAGE);
        }

        List<OtpToken> activeTokens = otpTokenRepository.findByEmailAndPurposeAndUsedFalseOrderByCreatedAtDesc(email, purpose);
        if (!activeTokens.isEmpty()) {
            OtpToken latest = activeTokens.getFirst();
            if (latest.getCreatedAt() != null) {
                Instant allowedAt = latest.getCreatedAt().plusSeconds(OTP_RESEND_COOLDOWN_SECONDS);
                Instant now = Instant.now();
                if (allowedAt.isAfter(now)) {
                    long waitSeconds = Math.max(1L, Duration.between(now, allowedAt).getSeconds());
                    throw AuthException.tooManyRequests("Please wait " + waitSeconds + " seconds before requesting another OTP.");
                }
            }
        }

        String otp = String.format("%06d", secureRandom.nextInt(1000000));
        String hashedOtp = passwordEncoder.encode(otp);

        OtpToken token = OtpToken.builder()
                .email(email)
                .otpHash(hashedOtp)
                .purpose(purpose)
                .expiresAt(Instant.now().plusSeconds(OTP_EXPIRATION_MINUTES * 60))
                .used(false)
                .build();

        otpTokenRepository.saveAndFlush(token);

        String subject = switch (purpose) {
            case REGISTRATION -> "TradeSim - Complete Your Registration";
            case FORGOT_PASSWORD -> "TradeSim - Password Reset Request";
            case CHANGE_EMAIL -> "TradeSim - Verify Your New Email";
            case UNLOCK_SETTINGS -> "TradeSim - Unlock Account Settings (Demo Mode)";
        };

        emailService.sendOtpEmail(email, otp, subject);
    }

    @Transactional
    public void verifyOtp(String email, String rawOtp, OtpPurpose purpose) {
        if (isRestrictedOtpEmail(email)) {
            throw AuthException.forbidden(DEMO_OTP_BLOCKED_MESSAGE);
        }

        List<OtpToken> tokens = otpTokenRepository.findByEmailAndPurposeAndUsedFalseOrderByCreatedAtDesc(email, purpose);

        if (tokens.isEmpty()) {
            throw AuthException.unauthorized("Invalid or expired OTP");
        }

        OtpToken latestToken = tokens.getFirst();

        if (latestToken.getExpiresAt().isBefore(Instant.now())) {
            throw AuthException.unauthorized("OTP has expired");
        }

        if (!passwordEncoder.matches(rawOtp, latestToken.getOtpHash())) {
            throw AuthException.unauthorized("Invalid OTP");
        }

        latestToken.setUsed(true);
        otpTokenRepository.save(latestToken);
    }
}