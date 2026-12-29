package com.siddharth.tradesim_backend.user;

import com.siddharth.tradesim_backend.auth.model.UserPrincipal;
import com.siddharth.tradesim_backend.user.dto.*;
import com.siddharth.tradesim_backend.user.service.DemoSettingsLockService;
import com.siddharth.tradesim_backend.user.service.UserService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("users")
@RequiredArgsConstructor
public class UserController {
    private final UserService userService;
    private final DemoSettingsLockService demoSettingsLockService;

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<UserListResponse>> getAllUsers() {
        return ResponseEntity.ok(userService.fetchAllUsers());
    }

    @GetMapping("profile")
    public ResponseEntity<UserProfileResponse> getMyProfile(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(userService.fetchUserProfile(principal.getUserId()));
    }

    @GetMapping("settings-lock")
    public ResponseEntity<SettingsLockStatusResponse> getSettingsLockStatus(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(demoSettingsLockService.getStatus(principal.getUserId()));
    }

    @PostMapping("settings-lock/otp/send")
    public ResponseEntity<Void> sendSettingsUnlockOtp(@AuthenticationPrincipal UserPrincipal principal) {
        demoSettingsLockService.requestUnlockOtp(principal.getUserId());
        return ResponseEntity.ok().build();
    }

    @PostMapping("settings-lock/unlock")
    public ResponseEntity<SettingsLockStatusResponse> unlockSettings(
            @Valid @RequestBody UnlockSettingsRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(demoSettingsLockService.unlockSettings(principal.getUserId(), request.otp()));
    }

    @PostMapping("settings-lock/lock")
    public ResponseEntity<SettingsLockStatusResponse> lockSettings(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(demoSettingsLockService.lockSettings(principal.getUserId()));
    }

    @PutMapping("profile/edit")
    public ResponseEntity<UserProfileResponse> editProfile(@Valid @RequestBody EditProfileRequest request, @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(userService.editProfile(principal.getUserId(), request));
    }

    @PutMapping("password/change")
    public ResponseEntity<Void> changePassword(@Valid @RequestBody ChangePasswordRequest request, @AuthenticationPrincipal UserPrincipal principal) {
        userService.changePassword(principal.getUserId(), request);
        return ResponseEntity.ok().build();
    }

    @PostMapping("email/change/initiate")
    public ResponseEntity<Void> initiateEmailChange(@Valid @RequestBody InitiateEmailChangeRequest request, @AuthenticationPrincipal UserPrincipal principal) {
        userService.initiateEmailChange(principal.getUserId(), request);
        return ResponseEntity.ok().build();
    }

    @PutMapping("email/change/verify")
    public ResponseEntity<UserProfileResponse> verifyEmailChange(@Valid @RequestBody VerifyEmailChangeRequest request, @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(userService.verifyEmailChange(principal.getUserId(), request));
    }

    @PostMapping("profile/bank-balance")
    @PreAuthorize("hasAnyRole('USER', 'COMPANY_REPRESENTATIVE')")
    public ResponseEntity<BankBalanceResponse> getBankBalance(@Valid @RequestBody BankBalanceRequest request, @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(userService.fetchBankBalance(principal.getUserId(), request));
    }

    @PutMapping("change/{userId}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ChangeUserStatusResponse> changeStatus(@PathVariable UUID userId, @Valid @RequestBody ChangeUserStatusRequest request) {
        return ResponseEntity.ok(userService.changeStatus(userId, request.status()));
    }

    @PutMapping("change/{userId}/role")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ChangeUserRoleResponse> changeRole(@PathVariable UUID userId, @Valid @RequestBody ChangeUserRoleRequest request) {
        return ResponseEntity.ok(userService.changeRole(userId, request.role()));
    }

    @PutMapping("profile/theme")
    public ResponseEntity<UserProfileResponse> updateTheme(@Valid @RequestBody UpdateThemeRequest request, @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(userService.updateTheme(principal.getUserId(), request.theme()));
    }
}