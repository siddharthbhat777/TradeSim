package com.siddharth.tradesim_backend.user;

import com.siddharth.tradesim_backend.auth.enums.AccountStatus;
import com.siddharth.tradesim_backend.auth.enums.Role;
import com.siddharth.tradesim_backend.auth.enums.ThemePreference;
import com.siddharth.tradesim_backend.auth.model.User;
import com.siddharth.tradesim_backend.auth.model.UserPrincipal;
import com.siddharth.tradesim_backend.user.dto.*;
import com.siddharth.tradesim_backend.user.service.DemoSettingsLockService;
import com.siddharth.tradesim_backend.user.service.UserService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class UserControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private UserService userService;

    @MockitoBean
    private DemoSettingsLockService demoSettingsLockService;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void authenticatedUserShouldFetchOwnProfile() throws Exception {
        UUID userId = UUID.randomUUID();

        User user = User.builder()
                .id(userId)
                .username("sid")
                .password("password")
                .role(Role.USER)
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        UserPrincipal principal = new UserPrincipal(user);

        UserProfileResponse response = new UserProfileResponse(
                userId,
                "Siddharth Bhat",
                "sid",
                "sid@test.com",
                "HDFC Bank",
                Role.USER,
                AccountStatus.ACTIVE,
                ThemePreference.SYSTEM,
                "IN",
                null
        );

        when(userService.fetchUserProfile(eq(userId))).thenReturn(response);

        mockMvc.perform(
                        get("/users/profile")
                                .with(authentication(
                                        new UsernamePasswordAuthenticationToken(
                                                principal,
                                                null,
                                                principal.getAuthorities()
                                        )
                                ))
                )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(userId.toString()))
                .andExpect(jsonPath("$.fullName").value("Siddharth Bhat"))
                .andExpect(jsonPath("$.linkedBankName").value("HDFC Bank"))
                .andExpect(jsonPath("$.themePreference").value("SYSTEM"))
                .andExpect(jsonPath("$.username").value("sid"));
    }

    @Test
    void authenticatedUserShouldFetchSettingsLockStatus() throws Exception {
        UUID userId = UUID.randomUUID();
        User user = User.builder().id(userId).username("sid").password("password").role(Role.USER).accountStatus(AccountStatus.ACTIVE).build();
        UserPrincipal principal = new UserPrincipal(user);

        SettingsLockStatusResponse response = new SettingsLockStatusResponse(true, false, null, 0L);
        when(demoSettingsLockService.getStatus(eq(userId))).thenReturn(response);

        mockMvc.perform(get("/users/settings-lock")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.demoModeActive").value(true))
                .andExpect(jsonPath("$.unlocked").value(false))
                .andExpect(jsonPath("$.remainingSeconds").value(0));
    }

    @Test
    void authenticatedUserShouldRequestSettingsUnlockOtp() throws Exception {
        UUID userId = UUID.randomUUID();
        User user = User.builder().id(userId).username("sid").password("password").role(Role.USER).accountStatus(AccountStatus.ACTIVE).build();
        UserPrincipal principal = new UserPrincipal(user);

        mockMvc.perform(post("/users/settings-lock/otp/send")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()))))
                .andExpect(status().isOk());

        verify(demoSettingsLockService).requestUnlockOtp(eq(userId));
    }

    @Test
    void authenticatedUserShouldUnlockSettingsWithValidOtp() throws Exception {
        UUID userId = UUID.randomUUID();
        User user = User.builder().id(userId).username("sid").password("password").role(Role.USER).accountStatus(AccountStatus.ACTIVE).build();
        UserPrincipal principal = new UserPrincipal(user);

        UnlockSettingsRequest request = new UnlockSettingsRequest("123456");
        SettingsLockStatusResponse response = new SettingsLockStatusResponse(true, true, Instant.now().plusSeconds(600), 600L);

        when(demoSettingsLockService.unlockSettings(eq(userId), eq("123456"))).thenReturn(response);

        mockMvc.perform(post("/users/settings-lock/unlock")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.demoModeActive").value(true))
                .andExpect(jsonPath("$.unlocked").value(true))
                .andExpect(jsonPath("$.remainingSeconds").value(600));
    }

    @Test
    void unlockSettingsShouldRejectInvalidOtpFormat() throws Exception {
        UUID userId = UUID.randomUUID();
        User user = User.builder().id(userId).username("sid").password("password").role(Role.USER).accountStatus(AccountStatus.ACTIVE).build();
        UserPrincipal principal = new UserPrincipal(user);

        UnlockSettingsRequest request = new UnlockSettingsRequest("123");

        mockMvc.perform(post("/users/settings-lock/unlock")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.fieldErrors.otp").exists());
    }

    @Test
    void authenticatedUserShouldLockSettings() throws Exception {
        UUID userId = UUID.randomUUID();
        User user = User.builder().id(userId).username("sid").password("password").role(Role.USER).accountStatus(AccountStatus.ACTIVE).build();
        UserPrincipal principal = new UserPrincipal(user);

        SettingsLockStatusResponse response = new SettingsLockStatusResponse(true, false, null, 0L);
        when(demoSettingsLockService.lockSettings(eq(userId))).thenReturn(response);

        mockMvc.perform(post("/users/settings-lock/lock")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unlocked").value(false));

        verify(demoSettingsLockService).lockSettings(eq(userId));
    }

    @Test
    void authenticatedUserShouldInitiateEmailChange() throws Exception {
        UUID userId = UUID.randomUUID();
        User user = User.builder().id(userId).username("sid").password("password").role(Role.USER).accountStatus(AccountStatus.ACTIVE).build();
        UserPrincipal principal = new UserPrincipal(user);

        InitiateEmailChangeRequest request = new InitiateEmailChangeRequest("new@test.com");

        mockMvc.perform(post("/users/email/change/initiate")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk());

        verify(userService).initiateEmailChange(eq(userId), any(InitiateEmailChangeRequest.class));
    }

    @Test
    void authenticatedUserShouldEditProfile() throws Exception {
        UUID userId = UUID.randomUUID();

        User user = User.builder()
                .id(userId)
                .username("sid")
                .password("password")
                .role(Role.USER)
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        UserPrincipal principal = new UserPrincipal(user);

        EditProfileRequest request = new EditProfileRequest("Updated Name", "Updated Bank");

        UserProfileResponse response = new UserProfileResponse(
                userId,
                "Updated Name",
                "sid",
                "sid@test.com",
                "Updated Bank",
                Role.USER,
                AccountStatus.ACTIVE,
                ThemePreference.SYSTEM,
                "IN",
                null
        );

        when(userService.editProfile(eq(userId), any(EditProfileRequest.class))).thenReturn(response);

        mockMvc.perform(
                        put("/users/profile/edit")
                                .with(authentication(
                                        new UsernamePasswordAuthenticationToken(
                                                principal,
                                                null,
                                                principal.getAuthorities()
                                        )
                                ))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(request))
                )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("Updated Name"))
                .andExpect(jsonPath("$.linkedBankName").value("Updated Bank"));
    }

    @Test
    void shouldReturnBankBalanceOnValidPassword() throws Exception {
        UUID userId = UUID.randomUUID();
        User admin = User.builder().id(userId).username("admin").password("password").role(Role.USER).accountStatus(AccountStatus.ACTIVE).build();
        UserPrincipal principal = new UserPrincipal(admin);

        BankBalanceRequest request = new BankBalanceRequest("password123");
        BankBalanceResponse response = new BankBalanceResponse(BigDecimal.valueOf(10000));

        when(userService.fetchBankBalance(eq(userId), any(BankBalanceRequest.class))).thenReturn(response);

        mockMvc.perform(post("/users/profile/bank-balance")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bankBalance").value(10000));
    }

    @Test
    void shouldChangePasswordSuccessfully() throws Exception {
        UUID userId = UUID.randomUUID();
        User admin = User.builder().id(userId).username("admin").password("password").role(Role.USER).accountStatus(AccountStatus.ACTIVE).build();
        UserPrincipal principal = new UserPrincipal(admin);

        ChangePasswordRequest request = new ChangePasswordRequest("OldPass@123", "NewPass@123");

        mockMvc.perform(put("/users/password/change")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk());

        verify(userService).changePassword(eq(userId), any(ChangePasswordRequest.class));
    }

    @Test
    void shouldReturnConflictWhenNewPasswordIsSameAsCurrentPassword() throws Exception {
        UUID userId = UUID.randomUUID();
        User admin = User.builder().id(userId).username("admin").password("password").role(Role.USER).accountStatus(AccountStatus.ACTIVE).build();
        UserPrincipal principal = new UserPrincipal(admin);

        ChangePasswordRequest request = new ChangePasswordRequest("OldPass@123", "OldPass@123");

        doThrow(UserException.conflict("New password cannot be the same as the current password"))
                .when(userService).changePassword(eq(userId), any(ChangePasswordRequest.class));

        mockMvc.perform(put("/users/password/change")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("USER_CONFLICT"))
                .andExpect(jsonPath("$.message").value("New password cannot be the same as the current password"));
    }

    @Test
    void adminShouldChangeUserStatus() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID targetUserId = UUID.randomUUID();

        User admin = User.builder()
                .id(adminId)
                .username("admin")
                .password("password")
                .role(Role.ADMIN)
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        UserPrincipal principal = new UserPrincipal(admin);

        ChangeUserStatusRequest request = new ChangeUserStatusRequest(AccountStatus.SUSPENDED);

        ChangeUserStatusResponse response = new ChangeUserStatusResponse(
                targetUserId,
                "test_user",
                "test@email.com",
                Role.USER,
                AccountStatus.SUSPENDED
        );

        when(userService.changeStatus(eq(targetUserId), eq(AccountStatus.SUSPENDED))).thenReturn(response);

        mockMvc.perform(
                        put("/users/change/{userId}/status", targetUserId)
                                .with(authentication(
                                        new UsernamePasswordAuthenticationToken(
                                                principal,
                                                null,
                                                principal.getAuthorities()
                                        )
                                ))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(request))
                )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accountStatus").value("SUSPENDED"))
                .andExpect(jsonPath("$.username").value("test_user"));
    }

    @Test
    void nonAdminShouldNotChangeUserStatus() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID targetUserId = UUID.randomUUID();

        User user = User.builder()
                .id(userId)
                .username("sid")
                .password("password")
                .role(Role.USER)
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        UserPrincipal principal = new UserPrincipal(user);

        ChangeUserStatusRequest request = new ChangeUserStatusRequest(AccountStatus.BANNED);

        mockMvc.perform(
                        put("/users/change/{userId}/status", targetUserId)
                                .with(authentication(
                                        new UsernamePasswordAuthenticationToken(
                                                principal,
                                                null,
                                                principal.getAuthorities()
                                        )
                                ))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(request))
                )
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("ACCESS_DENIED"));
    }

    @Test
    void adminShouldChangeUserRole() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID targetUserId = UUID.randomUUID();

        User admin = User.builder()
                .id(adminId)
                .username("admin")
                .password("password")
                .role(Role.ADMIN)
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        UserPrincipal principal = new UserPrincipal(admin);

        ChangeUserRoleRequest request = new ChangeUserRoleRequest(Role.COMPANY_REPRESENTATIVE);

        ChangeUserRoleResponse response = new ChangeUserRoleResponse(
                targetUserId,
                "normal1",
                "normal1@example.com",
                Role.COMPANY_REPRESENTATIVE,
                AccountStatus.ACTIVE
        );

        when(userService.changeRole(eq(targetUserId), eq(Role.COMPANY_REPRESENTATIVE))).thenReturn(response);

        mockMvc.perform(
                        put("/users/change/{userId}/role", targetUserId)
                                .with(authentication(
                                        new UsernamePasswordAuthenticationToken(
                                                principal,
                                                null,
                                                principal.getAuthorities()
                                        )
                                ))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(request))
                )
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("COMPANY_REPRESENTATIVE"))
                .andExpect(jsonPath("$.username").value("normal1"));
    }

    @Test
    void nonAdminShouldNotChangeUserRole() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID targetUserId = UUID.randomUUID();

        User user = User.builder()
                .id(userId)
                .username("sid")
                .password("password")
                .role(Role.USER)
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        UserPrincipal principal = new UserPrincipal(user);

        ChangeUserRoleRequest request = new ChangeUserRoleRequest(Role.COMPANY_REPRESENTATIVE);

        mockMvc.perform(
                        put("/users/change/{userId}/role", targetUserId)
                                .with(authentication(
                                        new UsernamePasswordAuthenticationToken(
                                                principal,
                                                null,
                                                principal.getAuthorities()
                                        )
                                ))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(request))
                )
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("ACCESS_DENIED"));
    }

    @Test
    void unknownUserShouldReturnNotFound() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID targetUserId = UUID.randomUUID();

        User admin = User.builder()
                .id(adminId)
                .username("admin")
                .password("password")
                .role(Role.ADMIN)
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        UserPrincipal principal = new UserPrincipal(admin);

        ChangeUserStatusRequest request = new ChangeUserStatusRequest(AccountStatus.SUSPENDED);

        when(userService.changeStatus(eq(targetUserId), eq(AccountStatus.SUSPENDED)))
                .thenThrow(UserException.notFound("User not found"));

        mockMvc.perform(
                        put("/users/change/{userId}/status", targetUserId)
                                .with(authentication(
                                        new UsernamePasswordAuthenticationToken(
                                                principal,
                                                null,
                                                principal.getAuthorities()
                                        )
                                ))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(request))
                )
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.errorCode").value("USER_NOT_FOUND"))
                .andExpect(jsonPath("$.message").value("User not found"));
    }
}