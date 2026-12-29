package com.siddharth.tradesim_backend.user.service;

import com.siddharth.tradesim_backend.auth.AuthException;
import com.siddharth.tradesim_backend.auth.enums.AccountStatus;
import com.siddharth.tradesim_backend.auth.enums.Role;
import com.siddharth.tradesim_backend.auth.enums.ThemePreference;
import com.siddharth.tradesim_backend.auth.model.User;
import com.siddharth.tradesim_backend.auth.repository.AuthRepository;
import com.siddharth.tradesim_backend.auth.service.OtpService;
import com.siddharth.tradesim_backend.company.enums.CompanyRepresentativeAssignmentStatus;
import com.siddharth.tradesim_backend.company.repository.CompanyRepresentativeAssignmentRepository;
import com.siddharth.tradesim_backend.notification.NotificationService;
import com.siddharth.tradesim_backend.notification.enums.NotificationType;
import com.siddharth.tradesim_backend.order.enums.OrderStatus;
import com.siddharth.tradesim_backend.order.model.Order;
import com.siddharth.tradesim_backend.order.repository.OrderRepository;
import com.siddharth.tradesim_backend.order.service.OrderLifecycleService;
import com.siddharth.tradesim_backend.user.UserException;
import com.siddharth.tradesim_backend.user.dto.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Mockito;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock
    private AuthRepository authRepository;

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private OrderLifecycleService orderLifecycleService;

    @Mock
    private CompanyRepresentativeAssignmentRepository companyRepresentativeAssignmentRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private OtpService otpService;

    @Mock
    private NotificationService notificationService;

    @Mock
    private DemoSettingsLockService demoSettingsLockService;

    @InjectMocks
    private UserService userService;

    @Test
    void shouldFetchUserProfileSuccessfully() {
        UUID userId = UUID.randomUUID();

        User user = User.builder()
                .id(userId)
                .fullName("Siddharth Bhat")
                .username("sid")
                .email("sid@test.com")
                .linkedBankName("HDFC Bank")
                .role(Role.USER)
                .accountStatus(AccountStatus.ACTIVE)
                .themePreference(ThemePreference.SYSTEM)
                .countryCode("IN")
                .bankBalance(BigDecimal.valueOf(1000000))
                .build();

        when(authRepository.findById(userId)).thenReturn(Optional.of(user));

        UserProfileResponse response = userService.fetchUserProfile(userId);

        assertEquals(userId, response.id());
        assertEquals("Siddharth Bhat", response.fullName());
        assertEquals("HDFC Bank", response.linkedBankName());
        assertEquals(ThemePreference.SYSTEM, response.themePreference());
        assertEquals("IN", response.countryCode());
    }

    @Test
    void shouldEditProfileSuccessfully() {
        UUID userId = UUID.randomUUID();

        User user = User.builder()
                .id(userId)
                .fullName("Old Name")
                .username("sid")
                .email("sid@test.com")
                .linkedBankName("Old Bank")
                .role(Role.USER)
                .accountStatus(AccountStatus.ACTIVE)
                .themePreference(ThemePreference.SYSTEM)
                .countryCode("IN")
                .bankBalance(BigDecimal.valueOf(1000000))
                .build();

        EditProfileRequest request = new EditProfileRequest("New Name", "New Bank");

        when(authRepository.findById(userId)).thenReturn(Optional.of(user));
        when(authRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        UserProfileResponse response = userService.editProfile(userId, request);

        assertEquals("New Name", response.fullName());
        assertEquals("New Bank", response.linkedBankName());
        verify(demoSettingsLockService).assertSettingsUnlocked(userId);
        verify(authRepository).save(user);
    }

    @Test
    void shouldBlockSensitiveSettingsChangesWhenDemoLockIsActive() {
        UUID userId = UUID.randomUUID();

        Mockito.doThrow(UserException.forbidden("Settings are locked in Demo Mode. Verify via email OTP to unlock editing."))
                .when(demoSettingsLockService).assertSettingsUnlocked(userId);

        assertThrows(UserException.class, () -> userService.editProfile(userId, new EditProfileRequest("New Name", "New Bank")));
        assertThrows(UserException.class, () -> userService.changePassword(userId, new ChangePasswordRequest("oldpass", "NewPass@123")));
        assertThrows(UserException.class, () -> userService.initiateEmailChange(userId, new InitiateEmailChangeRequest("new@test.com")));
        assertThrows(UserException.class, () -> userService.verifyEmailChange(userId, new VerifyEmailChangeRequest("new@test.com", "123456")));

        verifyNoInteractions(authRepository, otpService);
    }

    @Test
    void shouldAllowThemeUpdateWithoutCheckingSettingsLock() {
        UUID userId = UUID.randomUUID();
        User user = User.builder()
                .id(userId)
                .fullName("Siddharth Bhat")
                .username("sid")
                .email("sid@test.com")
                .linkedBankName("HDFC Bank")
                .role(Role.USER)
                .accountStatus(AccountStatus.ACTIVE)
                .themePreference(ThemePreference.SYSTEM)
                .countryCode("IN")
                .build();

        when(authRepository.findById(userId)).thenReturn(Optional.of(user));
        when(authRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        UserProfileResponse response = userService.updateTheme(userId, ThemePreference.DARK);

        assertEquals(ThemePreference.DARK, response.themePreference());
        verifyNoInteractions(demoSettingsLockService);
    }

    @Test
    void shouldFetchBankBalanceSuccessfully() {
        UUID userId = UUID.randomUUID();
        BankBalanceRequest request = new BankBalanceRequest("password123");

        User user = User.builder()
                .id(userId)
                .password("encoded")
                .bankBalance(BigDecimal.valueOf(50000))
                .build();

        when(authRepository.findById(userId)).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("password123", "encoded")).thenReturn(true);

        BankBalanceResponse response = userService.fetchBankBalance(userId, request);

        assertEquals(BigDecimal.valueOf(50000), response.bankBalance());
        verifyNoInteractions(demoSettingsLockService);
    }

    @Test
    void shouldThrowWhenInvalidPasswordForBankBalance() {
        UUID userId = UUID.randomUUID();
        BankBalanceRequest request = new BankBalanceRequest("wrongpass");

        User user = User.builder()
                .id(userId)
                .password("encoded")
                .build();

        when(authRepository.findById(userId)).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("wrongpass", "encoded")).thenReturn(false);

        assertThrows(AuthException.class, () -> userService.fetchBankBalance(userId, request));
    }

    @Test
    void shouldChangePasswordSuccessfully() {
        UUID userId = UUID.randomUUID();
        ChangePasswordRequest request = new ChangePasswordRequest("oldpass", "NewPass@123");

        User user = User.builder()
                .id(userId)
                .password("encoded")
                .build();

        when(authRepository.findById(userId)).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("oldpass", "encoded")).thenReturn(true);
        when(passwordEncoder.matches("NewPass@123", "encoded")).thenReturn(false);
        when(passwordEncoder.encode("NewPass@123")).thenReturn("newEncoded");

        userService.changePassword(userId, request);

        assertEquals("newEncoded", user.getPassword());
        verify(demoSettingsLockService).assertSettingsUnlocked(userId);
        verify(authRepository).save(user);
    }

    @Test
    void shouldThrowWhenInvalidCurrentPasswordForChangePassword() {
        UUID userId = UUID.randomUUID();
        ChangePasswordRequest request = new ChangePasswordRequest("wrongpass", "NewPass@123");

        User user = User.builder()
                .id(userId)
                .password("encoded")
                .build();

        when(authRepository.findById(userId)).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("wrongpass", "encoded")).thenReturn(false);

        assertThrows(AuthException.class, () -> userService.changePassword(userId, request));
    }

    @Test
    void shouldThrowWhenNewPasswordIsSameAsCurrentPassword() {
        UUID userId = UUID.randomUUID();
        ChangePasswordRequest request = new ChangePasswordRequest("oldpass", "oldpass");

        User user = User.builder()
                .id(userId)
                .password("encoded")
                .build();

        when(authRepository.findById(userId)).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("oldpass", "encoded")).thenReturn(true);

        UserException exception = assertThrows(UserException.class, () -> userService.changePassword(userId, request));
        assertEquals("New password cannot be the same as the current password", exception.getMessage());
    }

    @Test
    void shouldThrowExceptionWhenUserNotFound() {
        UUID userId = UUID.randomUUID();

        when(authRepository.findById(userId)).thenReturn(Optional.empty());

        assertThrows(UserException.class, () -> userService.changeStatus(userId, AccountStatus.SUSPENDED));
    }

    @Test
    void shouldNotAllowStatusChangeForBannedUser() {
        UUID userId = UUID.randomUUID();

        User user = User.builder()
                .id(userId)
                .accountStatus(AccountStatus.BANNED)
                .build();

        when(authRepository.findById(userId)).thenReturn(Optional.of(user));

        assertThrows(UserException.class, () -> userService.changeStatus(userId, AccountStatus.ACTIVE));
    }

    @Test
    void shouldNotAllowAdminToDeactivateUser() {
        UUID userId = UUID.randomUUID();

        User user = User.builder()
                .id(userId)
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        when(authRepository.findById(userId)).thenReturn(Optional.of(user));

        assertThrows(UserException.class, () -> userService.changeStatus(userId, AccountStatus.DEACTIVATED));
    }

    @Test
    void shouldBanUserAndCancelAllOpenAndPartiallyFilledOrders() {
        UUID userId = UUID.randomUUID();

        User user = User.builder()
                .id(userId)
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        Order openOrder = Order.builder()
                .status(OrderStatus.OPEN)
                .build();

        Order partialOrder = Order.builder()
                .status(OrderStatus.PARTIALLY_FILLED)
                .build();

        when(authRepository.findById(userId)).thenReturn(Optional.of(user));
        when(orderRepository.findByUserIdAndStatusIn(eq(userId), eq(List.of(OrderStatus.OPEN, OrderStatus.PARTIALLY_FILLED)))).thenReturn(List.of(openOrder, partialOrder));
        when(authRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        userService.changeStatus(userId, AccountStatus.BANNED);

        assertEquals(AccountStatus.BANNED, user.getAccountStatus());
        verify(orderLifecycleService).cancelOrder(openOrder);
        verify(orderLifecycleService).cancelOrder(partialOrder);
        verify(authRepository).save(user);
    }

    @Test
    void shouldChangeUserStatusNormally() {
        UUID userId = UUID.randomUUID();

        User user = User.builder()
                .id(userId)
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        when(authRepository.findById(userId)).thenReturn(Optional.of(user));
        when(authRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        userService.changeStatus(userId, AccountStatus.SUSPENDED);

        assertEquals(AccountStatus.SUSPENDED, user.getAccountStatus());
        verify(authRepository).save(user);
    }

    @Test
    void shouldChangeRoleFromUserToCompanyRepresentativeAndNotifyUser() {
        UUID userId = UUID.randomUUID();

        User user = User.builder()
                .id(userId)
                .username("normal1")
                .email("normal1@example.com")
                .role(Role.USER)
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        when(authRepository.findById(userId)).thenReturn(Optional.of(user));
        when(authRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        userService.changeRole(userId, Role.COMPANY_REPRESENTATIVE);

        assertEquals(Role.COMPANY_REPRESENTATIVE, user.getRole());
        verify(authRepository).save(user);
        verify(notificationService).notifyUser(
                eq(userId),
                eq("You have been promoted to Company Representative. Your workspace permissions have been updated."),
                eq(userId.toString()),
                eq(NotificationType.ROLE_CHANGE),
                eq("/app/portfolio")
        );
    }

    @Test
    void shouldDemoteCompanyRepresentativeToUserAndNotifyUser() {
        UUID userId = UUID.randomUUID();

        User user = User.builder()
                .id(userId)
                .username("rep1")
                .email("rep1@example.com")
                .role(Role.COMPANY_REPRESENTATIVE)
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        when(authRepository.findById(userId)).thenReturn(Optional.of(user));
        when(companyRepresentativeAssignmentRepository.existsByUserIdAndStatus(userId, CompanyRepresentativeAssignmentStatus.ACTIVE)).thenReturn(false);
        when(authRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        userService.changeRole(userId, Role.USER);

        assertEquals(Role.USER, user.getRole());
        verify(notificationService).notifyUser(
                eq(userId),
                eq("Your account role has been changed to User. Your workspace permissions have been updated."),
                eq(userId.toString()),
                eq(NotificationType.ROLE_CHANGE),
                eq("/app/portfolio")
        );
    }

    @Test
    void shouldNotNotifyWhenRoleIsUnchanged() {
        UUID userId = UUID.randomUUID();

        User user = User.builder()
                .id(userId)
                .username("normal1")
                .email("normal1@example.com")
                .role(Role.USER)
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        when(authRepository.findById(userId)).thenReturn(Optional.of(user));
        when(authRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        userService.changeRole(userId, Role.USER);

        verify(notificationService, never()).notifyUser(any(), any(), any(), any(), any());
    }

    @Test
    void shouldRejectAdminRoleAssignment() {
        UUID userId = UUID.randomUUID();

        User user = User.builder()
                .id(userId)
                .role(Role.USER)
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        when(authRepository.findById(userId)).thenReturn(Optional.of(user));

        assertThrows(UserException.class, () -> userService.changeRole(userId, Role.ADMIN));
    }

    @Test
    void shouldRejectChangingRoleOfAdminUser() {
        UUID userId = UUID.randomUUID();

        User user = User.builder()
                .id(userId)
                .role(Role.ADMIN)
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        when(authRepository.findById(userId)).thenReturn(Optional.of(user));

        assertThrows(UserException.class, () -> userService.changeRole(userId, Role.USER));
    }

    @Test
    void shouldRejectDemotionWhenActiveCompanyAssignmentsExist() {
        UUID userId = UUID.randomUUID();

        User user = User.builder()
                .id(userId)
                .role(Role.COMPANY_REPRESENTATIVE)
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        when(authRepository.findById(userId)).thenReturn(Optional.of(user));
        when(companyRepresentativeAssignmentRepository.existsByUserIdAndStatus(userId, CompanyRepresentativeAssignmentStatus.ACTIVE)).thenReturn(true);

        assertThrows(UserException.class, () -> userService.changeRole(userId, Role.USER));
    }
}