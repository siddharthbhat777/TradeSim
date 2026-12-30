package com.siddharth.tradesim_backend.auth.service;

import com.siddharth.tradesim_backend.auth.AuthException;
import com.siddharth.tradesim_backend.auth.enums.AccountStatus;
import com.siddharth.tradesim_backend.auth.enums.Role;
import com.siddharth.tradesim_backend.auth.model.User;
import com.siddharth.tradesim_backend.auth.model.dto.AuthTokenResult;
import com.siddharth.tradesim_backend.auth.model.dto.DemoAccountSummaryResponse;
import com.siddharth.tradesim_backend.auth.model.dto.DemoAccountsResponse;
import com.siddharth.tradesim_backend.auth.repository.AuthRepository;
import com.siddharth.tradesim_backend.company.enums.CompanyRepresentativeAssignmentRole;
import com.siddharth.tradesim_backend.company.enums.CompanyRepresentativeAssignmentStatus;
import com.siddharth.tradesim_backend.company.model.Company;
import com.siddharth.tradesim_backend.company.model.CompanyRepresentativeAssignment;
import com.siddharth.tradesim_backend.company.repository.CompanyRepository;
import com.siddharth.tradesim_backend.company.repository.CompanyRepresentativeAssignmentRepository;
import com.siddharth.tradesim_backend.order.enums.OrderStatus;
import com.siddharth.tradesim_backend.order.model.Order;
import com.siddharth.tradesim_backend.order.repository.OrderRepository;
import com.siddharth.tradesim_backend.position.PositionRepository;
import com.siddharth.tradesim_backend.position.model.Position;
import com.siddharth.tradesim_backend.trading_account.TradingAccountRepository;
import com.siddharth.tradesim_backend.trading_account.model.TradingAccount;
import com.siddharth.tradesim_backend.user.service.DemoSettingsLockService;
import com.siddharth.tradesim_backend.wallet.enums.MultiCurrencyStatus;
import com.siddharth.tradesim_backend.wallet.model.Wallet;
import com.siddharth.tradesim_backend.wallet.repository.WalletRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DemoAuthServiceTest {

    @Mock
    private DemoSettingsLockService demoSettingsLockService;

    @Mock
    private AuthRepository authRepository;

    @Mock
    private TradingAccountRepository tradingAccountRepository;

    @Mock
    private WalletRepository walletRepository;

    @Mock
    private PositionRepository positionRepository;

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private CompanyRepresentativeAssignmentRepository assignmentRepository;

    @Mock
    private CompanyRepository companyRepository;

    @Mock
    private JwtService jwtService;

    @Mock
    private RefreshTokenService refreshTokenService;

    private DemoAuthService demoAuthService;

    @BeforeEach
    void setUp() {
        demoAuthService = new DemoAuthService(
                demoSettingsLockService,
                authRepository,
                tradingAccountRepository,
                walletRepository,
                positionRepository,
                orderRepository,
                assignmentRepository,
                companyRepository,
                jwtService,
                refreshTokenService
        );
    }

    @Test
    void shouldReturnDisabledWhenDemoModeIsOff() {
        when(demoSettingsLockService.isDemoModeActive()).thenReturn(false);

        DemoAccountsResponse response = demoAuthService.getDemoAccounts();

        assertFalse(response.enabled());
        assertTrue(response.accounts().isEmpty());
        verifyNoInteractions(authRepository, tradingAccountRepository, walletRepository, positionRepository);
    }

    @Test
    void shouldReturnLiveDemoAccountSummariesSortedByRoleAndActivity() {
        UUID traderId = UUID.randomUUID();
        UUID repId = UUID.randomUUID();
        UUID companyId = UUID.randomUUID();

        User trader = User.builder()
                .id(traderId)
                .fullName("Aarav Mehta")
                .username("demo_trader1")
                .email("trader1@demo.tradesim.app")
                .role(Role.USER)
                .countryCode("IN")
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        User rep = User.builder()
                .id(repId)
                .fullName("Priya Nair")
                .username("demo_rep_primary")
                .email("rep1@demo.tradesim.app")
                .role(Role.COMPANY_REPRESENTATIVE)
                .countryCode("IN")
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        when(demoSettingsLockService.isDemoModeActive()).thenReturn(true);
        when(authRepository.findActiveDemoAccounts()).thenReturn(List.of(rep, trader));
        when(tradingAccountRepository.findByUserIdIn(any())).thenReturn(List.of(
                TradingAccount.builder().userId(traderId).baseCurrency("INR").build(),
                TradingAccount.builder().userId(repId).baseCurrency("INR").build()
        ));
        when(walletRepository.findByUserIdIn(any())).thenReturn(List.of(
                Wallet.builder().userId(traderId).multiCurrencyStatus(MultiCurrencyStatus.APPROVED).build(),
                Wallet.builder().userId(repId).multiCurrencyStatus(MultiCurrencyStatus.UNREQUESTED).build()
        ));
        when(positionRepository.findByUserIdIn(any())).thenReturn(List.of(
                Position.builder().userId(traderId).quantity(100).build(),
                Position.builder().userId(traderId).quantity(0).build(),
                Position.builder().userId(repId).quantity(50).build()
        ));
        when(orderRepository.findByUserIdInAndStatusIn(any(), eq(List.of(OrderStatus.OPEN, OrderStatus.PARTIALLY_FILLED))))
                .thenReturn(List.of(Order.builder().userId(traderId).status(OrderStatus.OPEN).build()));
        when(assignmentRepository.findByUserIdInAndStatus(any(), eq(CompanyRepresentativeAssignmentStatus.ACTIVE)))
                .thenReturn(List.of(
                        CompanyRepresentativeAssignment.builder()
                                .userId(repId)
                                .companyId(companyId)
                                .assignmentRole(CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT)
                                .status(CompanyRepresentativeAssignmentStatus.ACTIVE)
                                .build()
                ));
        when(companyRepository.findAllById(Set.of(companyId))).thenReturn(List.of(
                Company.builder().id(companyId).name("NovaGrid Technologies Ltd").code("NOVAGRID").build()
        ));

        DemoAccountsResponse response = demoAuthService.getDemoAccounts();

        assertTrue(response.enabled());
        assertEquals(2, response.accounts().size());

        DemoAccountSummaryResponse first = response.accounts().getFirst();
        assertEquals("demo_trader1", first.username());
        assertEquals(1, first.activePositionsCount());
        assertEquals(1, first.openOrdersCount());
        assertEquals(MultiCurrencyStatus.APPROVED, first.multiCurrencyStatus());
        assertNull(first.companyCode());

        DemoAccountSummaryResponse second = response.accounts().get(1);
        assertEquals("demo_rep_primary", second.username());
        assertEquals("NovaGrid Technologies Ltd", second.companyName());
        assertEquals("NOVAGRID", second.companyCode());
        assertEquals(CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT, second.companyAssignmentRole());
    }

    @Test
    void shouldLoginAsValidDemoAccount() {
        UUID traderId = UUID.randomUUID();
        User demoTrader = User.builder()
                .id(traderId)
                .username("demo_trader1")
                .email("trader1@demo.tradesim.app")
                .role(Role.USER)
                .bot(false)
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        when(demoSettingsLockService.isDemoModeActive()).thenReturn(true);
        when(authRepository.findById(traderId)).thenReturn(Optional.of(demoTrader));
        when(jwtService.generateToken(demoTrader)).thenReturn("demo-jwt");
        when(refreshTokenService.createRefreshToken(demoTrader)).thenReturn("demo-refresh");

        AuthTokenResult result = demoAuthService.loginAsDemo(traderId);

        assertEquals("demo-jwt", result.accessToken());
        assertEquals("demo-refresh", result.refreshToken());
        assertEquals("demo_trader1", result.username());
        assertEquals(Role.USER, result.role());
        verify(authRepository).save(demoTrader);
    }

    @Test
    void shouldRejectDemoLoginForAdminOrNonDemoAccounts() {
        UUID adminId = UUID.randomUUID();
        User admin = User.builder()
                .id(adminId)
                .username("tradesimadmin4531")
                .email("siddharthbhat777@gmail.com")
                .role(Role.ADMIN)
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        when(demoSettingsLockService.isDemoModeActive()).thenReturn(true);
        when(authRepository.findById(adminId)).thenReturn(Optional.of(admin));

        AuthException ex = assertThrows(AuthException.class, () -> demoAuthService.loginAsDemo(adminId));
        assertEquals("AUTH_FORBIDDEN", ex.getErrorCode());
        verifyNoInteractions(jwtService, refreshTokenService);
    }

    @Test
    void shouldRejectDemoLoginWhenDemoModeIsDisabled() {
        when(demoSettingsLockService.isDemoModeActive()).thenReturn(false);

        AuthException ex = assertThrows(AuthException.class, () -> demoAuthService.loginAsDemo(UUID.randomUUID()));
        assertEquals("AUTH_FORBIDDEN", ex.getErrorCode());
        verifyNoInteractions(authRepository, jwtService, refreshTokenService);
    }
}