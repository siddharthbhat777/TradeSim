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
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class DemoAuthService {
    private static final List<OrderStatus> ACTIVE_ORDER_STATUSES = List.of(
            OrderStatus.OPEN,
            OrderStatus.PARTIALLY_FILLED
    );

    private final DemoSettingsLockService demoSettingsLockService;
    private final AuthRepository authRepository;
    private final TradingAccountRepository tradingAccountRepository;
    private final WalletRepository walletRepository;
    private final PositionRepository positionRepository;
    private final OrderRepository orderRepository;
    private final CompanyRepresentativeAssignmentRepository assignmentRepository;
    private final CompanyRepository companyRepository;
    private final JwtService jwtService;
    private final RefreshTokenService refreshTokenService;

    @Transactional(readOnly = true)
    public DemoAccountsResponse getDemoAccounts() {
        if (!demoSettingsLockService.isDemoModeActive()) {
            return new DemoAccountsResponse(false, List.of());
        }

        List<User> demoUsers = authRepository.findActiveDemoAccounts();
        if (demoUsers.isEmpty()) {
            return new DemoAccountsResponse(true, List.of());
        }

        List<UUID> userIds = demoUsers.stream()
                .map(User::getId)
                .toList();

        Map<UUID, String> baseCurrencyByUserId = tradingAccountRepository.findByUserIdIn(userIds).stream()
                .collect(Collectors.toMap(
                        TradingAccount::getUserId,
                        TradingAccount::getBaseCurrency,
                        (existing, _) -> existing
                ));

        Map<UUID, MultiCurrencyStatus> multiCurrencyByUserId = walletRepository.findByUserIdIn(userIds).stream()
                .collect(Collectors.toMap(
                        Wallet::getUserId,
                        Wallet::getMultiCurrencyStatus,
                        (existing, _) -> existing
                ));

        Map<UUID, Integer> activePositionsByUserId = positionRepository.findByUserIdIn(userIds).stream()
                .filter(position -> position.getQuantity() > 0)
                .collect(Collectors.groupingBy(
                        Position::getUserId,
                        Collectors.collectingAndThen(Collectors.counting(), Long::intValue)
                ));

        Map<UUID, Integer> openOrdersByUserId = orderRepository
                .findByUserIdInAndStatusIn(userIds, ACTIVE_ORDER_STATUSES)
                .stream()
                .collect(Collectors.groupingBy(
                        Order::getUserId,
                        Collectors.collectingAndThen(Collectors.counting(), Long::intValue)
                ));

        Map<UUID, CompanyRepresentativeAssignment> assignmentByUserId = assignmentRepository
                .findByUserIdInAndStatus(userIds, CompanyRepresentativeAssignmentStatus.ACTIVE)
                .stream()
                .collect(Collectors.toMap(
                        CompanyRepresentativeAssignment::getUserId,
                        Function.identity(),
                        (existing, replacement) -> existing.getAssignmentRole() == CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT
                                ? existing
                                : replacement
                ));

        Set<UUID> companyIds = assignmentByUserId.values().stream()
                .map(CompanyRepresentativeAssignment::getCompanyId)
                .collect(Collectors.toSet());

        Map<UUID, Company> companyById = companyIds.isEmpty()
                ? Map.of()
                : companyRepository.findAllById(companyIds).stream()
                .collect(Collectors.toMap(Company::getId, Function.identity()));

        List<DemoAccountSummaryResponse> summaries = new ArrayList<>(demoUsers.size());
        for (User user : demoUsers) {
            UUID userId = user.getId();
            CompanyRepresentativeAssignment assignment = assignmentByUserId.get(userId);
            Company company = assignment != null ? companyById.get(assignment.getCompanyId()) : null;

            summaries.add(new DemoAccountSummaryResponse(
                    userId,
                    user.getFullName(),
                    user.getUsername(),
                    user.getRole(),
                    user.getCountryCode(),
                    baseCurrencyByUserId.getOrDefault(userId, "INR"),
                    multiCurrencyByUserId.getOrDefault(userId, MultiCurrencyStatus.UNREQUESTED),
                    activePositionsByUserId.getOrDefault(userId, 0),
                    openOrdersByUserId.getOrDefault(userId, 0),
                    company != null ? company.getName() : null,
                    company != null ? company.getCode() : null,
                    assignment != null ? assignment.getAssignmentRole() : null
            ));
        }

        summaries.sort(Comparator
                .comparingInt((DemoAccountSummaryResponse account) -> roleRank(account.role()))
                .thenComparingInt(account -> assignmentRank(account.companyAssignmentRole()))
                .thenComparing(Comparator.comparingInt(DemoAccountSummaryResponse::activePositionsCount).reversed())
                .thenComparing(DemoAccountSummaryResponse::username, String.CASE_INSENSITIVE_ORDER));

        return new DemoAccountsResponse(true, summaries);
    }

    @Transactional
    public AuthTokenResult loginAsDemo(UUID userId) {
        if (!demoSettingsLockService.isDemoModeActive()) {
            throw AuthException.forbidden("Instant demo login is currently disabled.");
        }

        User user = authRepository.findById(userId)
                .orElseThrow(() -> AuthException.notFound("Demo account is not available."));

        if (user.isBot() || user.getRole() == Role.ADMIN || !OtpService.isDemoEmail(user.getEmail())) {
            throw AuthException.forbidden("This account is not eligible for instant demo login.");
        }

        if (user.getAccountStatus() != AccountStatus.ACTIVE) {
            throw AuthException.forbidden("This demo account is not active.");
        }

        user.setLastLogin(Instant.now());
        authRepository.save(user);

        String accessToken = jwtService.generateToken(user);
        String refreshToken = refreshTokenService.createRefreshToken(user);

        return new AuthTokenResult(accessToken, refreshToken, user.getUsername(), user.getRole());
    }

    private int roleRank(Role role) {
        return switch (role) {
            case USER -> 0;
            case COMPANY_REPRESENTATIVE -> 1;
            case ADMIN -> 2;
        };
    }

    private int assignmentRank(CompanyRepresentativeAssignmentRole assignmentRole) {
        if (assignmentRole == CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT) {
            return 0;
        }
        if (assignmentRole == CompanyRepresentativeAssignmentRole.MANAGER) {
            return 1;
        }
        return 2;
    }
}