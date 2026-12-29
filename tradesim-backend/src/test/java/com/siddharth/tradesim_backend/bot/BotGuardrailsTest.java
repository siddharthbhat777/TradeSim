package com.siddharth.tradesim_backend.bot;

import com.siddharth.tradesim_backend.auth.enums.AccountStatus;
import com.siddharth.tradesim_backend.auth.enums.Role;
import com.siddharth.tradesim_backend.auth.model.User;
import com.siddharth.tradesim_backend.auth.repository.AuthRepository;
import com.siddharth.tradesim_backend.auth.service.OtpService;
import com.siddharth.tradesim_backend.bot.service.VisibilityFilterService;
import com.siddharth.tradesim_backend.company.repository.CompanyRepresentativeAssignmentRepository;
import com.siddharth.tradesim_backend.notification.NotificationRepository;
import com.siddharth.tradesim_backend.notification.NotificationService;
import com.siddharth.tradesim_backend.notification.enums.NotificationType;
import com.siddharth.tradesim_backend.order.repository.OrderRepository;
import com.siddharth.tradesim_backend.order.service.OrderLifecycleService;
import com.siddharth.tradesim_backend.risk.service.RiskService;
import com.siddharth.tradesim_backend.scheduler.LiquidationScheduler;
import com.siddharth.tradesim_backend.user.service.DemoSettingsLockService;
import com.siddharth.tradesim_backend.user.service.UserService;
import com.siddharth.tradesim_backend.user.dto.UserListResponse;
import org.jspecify.annotations.NonNull;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BotGuardrailsTest {

    @Mock
    private AuthRepository authRepository;

    @Mock
    private NotificationRepository notificationRepository;

    @Mock
    private SimpMessagingTemplate messagingTemplate;

    @Mock
    private RiskService riskService;

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private OrderLifecycleService orderLifecycleService;

    @Mock
    private CompanyRepresentativeAssignmentRepository assignmentRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private OtpService otpService;

    @Mock
    private VisibilityFilterService visibilityFilterService;

    @Mock
    private DemoSettingsLockService demoSettingsLockService;

    @Test
    void shouldSkipNotificationsForBotUsers() {
        NotificationService notificationService = new NotificationService(notificationRepository, messagingTemplate, authRepository);
        UUID botId = UUID.randomUUID();
        User bot = User.builder().id(botId).username("mm_bot").bot(true).build();

        when(authRepository.findById(botId)).thenReturn(Optional.of(bot));

        notificationService.notifyUser(botId, "Filled", "ref-1", NotificationType.ORDER_FILLED, "/app/order");

        verify(notificationRepository, never()).save(any());
        verifyNoInteractions(messagingTemplate);
    }

    @Test
    void shouldDelegateUserDirectoryFilteringToVisibilityFilterService() {
        UserService userService = getUserService();

        User human = User.builder().id(UUID.randomUUID()).fullName("Human").username("human").email("h@test.com").role(Role.USER).accountStatus(AccountStatus.ACTIVE).bot(false).build();
        User bot = User.builder().id(UUID.randomUUID()).fullName("Bot").username("bot").email("b@agents.tradesim.bot").role(Role.USER).accountStatus(AccountStatus.ACTIVE).bot(true).build();
        User admin = User.builder().id(UUID.randomUUID()).fullName("Admin").username("admin").email("a@test.com").role(Role.ADMIN).accountStatus(AccountStatus.ACTIVE).bot(false).build();

        when(authRepository.findAll()).thenReturn(List.of(human, bot, admin));
        when(visibilityFilterService.isUserVisible(human)).thenReturn(true);
        when(visibilityFilterService.isUserVisible(bot)).thenReturn(false);

        List<UserListResponse> result = userService.fetchAllUsers();

        assertThat(result).hasSize(1);
        assertThat(result.getFirst().username()).isEqualTo("human");
    }

    private @NonNull UserService getUserService() {
        NotificationService notificationService = new NotificationService(notificationRepository, messagingTemplate, authRepository);
        return new UserService(
                authRepository,
                orderRepository,
                orderLifecycleService,
                assignmentRepository,
                passwordEncoder,
                otpService,
                notificationService,
                visibilityFilterService,
                demoSettingsLockService
        );
    }

    @Test
    void shouldSkipBotsAndAdminsDuringLiquidationChecks() {
        LiquidationScheduler scheduler = new LiquidationScheduler(authRepository, riskService);
        UUID humanId = UUID.randomUUID();

        User human = User.builder().id(humanId).role(Role.USER).accountStatus(AccountStatus.ACTIVE).bot(false).build();
        User bot = User.builder().id(UUID.randomUUID()).role(Role.USER).accountStatus(AccountStatus.ACTIVE).bot(true).build();
        User admin = User.builder().id(UUID.randomUUID()).role(Role.ADMIN).accountStatus(AccountStatus.ACTIVE).bot(false).build();

        when(authRepository.findByAccountStatus(AccountStatus.ACTIVE)).thenReturn(List.of(human, bot, admin));

        scheduler.checkAllUsersForLiquidation();

        verify(riskService, times(1)).checkLiquidation(humanId);
        verifyNoMoreInteractions(riskService);
    }
}