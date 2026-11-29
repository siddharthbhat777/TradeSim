package com.siddharth.tradesim_backend.notification;

import com.siddharth.tradesim_backend.auth.model.User;
import com.siddharth.tradesim_backend.auth.repository.AuthRepository;
import com.siddharth.tradesim_backend.notification.enums.NotificationType;
import com.siddharth.tradesim_backend.notification.model.Notification;
import com.siddharth.tradesim_backend.notification.model.dto.NotificationResponse;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class NotificationServiceTest {

    @Mock
    private NotificationRepository notificationRepository;

    @Mock
    private SimpMessagingTemplate messagingTemplate;

    @Mock
    private AuthRepository authRepository;

    @InjectMocks
    private NotificationService notificationService;

    @AfterEach
    void tearDown() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void shouldSaveAndSendNotificationImmediatelyWhenNoTransactionIsActive() {
        UUID userId = UUID.randomUUID();
        UUID notifId = UUID.randomUUID();
        User user = User.builder().id(userId).username("sid").build();

        when(authRepository.findById(userId)).thenReturn(Optional.of(user));
        when(notificationRepository.save(any(Notification.class))).thenAnswer(invocation -> {
            Notification n = invocation.getArgument(0);
            n.setId(notifId);
            n.setCreatedAt(Instant.now());
            return n;
        });

        notificationService.notifyUser(userId, "Order filled", "ref-1", NotificationType.ORDER_FILLED, "/app/order");

        ArgumentCaptor<NotificationResponse> dtoCaptor = ArgumentCaptor.forClass(NotificationResponse.class);
        verify(messagingTemplate).convertAndSendToUser(eq("sid"), eq("/queue/alerts"), dtoCaptor.capture());

        NotificationResponse sent = dtoCaptor.getValue();
        assertThat(sent.id()).isEqualTo(notifId);
        assertThat(sent.message()).isEqualTo("Order filled");
        assertThat(sent.referenceId()).isEqualTo("ref-1");
        assertThat(sent.actionUrl()).isEqualTo("/app/order");
        assertThat(sent.type()).isEqualTo(NotificationType.ORDER_FILLED);
        assertThat(sent.isRead()).isFalse();
    }

    @Test
    void shouldDeferWebSocketSendUntilAfterTransactionCommit() {
        UUID userId = UUID.randomUUID();
        User user = User.builder().id(userId).username("sid").build();

        when(authRepository.findById(userId)).thenReturn(Optional.of(user));
        when(notificationRepository.save(any(Notification.class))).thenAnswer(invocation -> {
            Notification n = invocation.getArgument(0);
            n.setId(UUID.randomUUID());
            n.setCreatedAt(Instant.now());
            return n;
        });

        TransactionSynchronizationManager.initSynchronization();

        notificationService.notifyUser(userId, "Wallet approved", "wal-1", NotificationType.WALLET_REQUEST, "/app/wallet");

        verify(notificationRepository).save(any(Notification.class));
        verify(messagingTemplate, never()).convertAndSendToUser(anyString(), anyString(), any());

        for (TransactionSynchronization sync : TransactionSynchronizationManager.getSynchronizations()) {
            sync.afterCommit();
        }

        verify(messagingTemplate).convertAndSendToUser(eq("sid"), eq("/queue/alerts"), any(NotificationResponse.class));
    }

    @Test
    void shouldDoNothingWhenNotifyingMissingUser() {
        UUID userId = UUID.randomUUID();
        when(authRepository.findById(userId)).thenReturn(Optional.empty());

        notificationService.notifyUser(userId, "Msg", "ref", NotificationType.ORDER_FILLED, "/app/order");

        verifyNoInteractions(notificationRepository, messagingTemplate);
    }

    @Test
    void shouldPublishAdminSyncAfterCommitWhenTransactionIsActive() {
        TransactionSynchronizationManager.initSynchronization();

        notificationService.publishAdminSync("LISTING_UPDATE");

        verify(messagingTemplate, never()).convertAndSend(anyString(), any(Object.class));

        for (TransactionSynchronization sync : TransactionSynchronizationManager.getSynchronizations()) {
            sync.afterCommit();
        }

        verify(messagingTemplate).convertAndSend("/topic/admin-sync", "{\"type\": \"LISTING_UPDATE\"}");
    }

    @Test
    void shouldPublishAdminSyncImmediatelyWhenNoTransactionIsActive() {
        notificationService.publishAdminSync("IPO_UPDATE");

        verify(messagingTemplate).convertAndSend("/topic/admin-sync", "{\"type\": \"IPO_UPDATE\"}");
    }

    @Test
    void shouldFetchUserNotificationsWithActionUrl() {
        UUID userId = UUID.randomUUID();
        Notification notification = Notification.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .message("IPO finalized")
                .referenceId("ipo-1")
                .actionUrl("/app/ipo?tab=APPLIED")
                .type(NotificationType.IPO_ALLOTMENT)
                .isRead(false)
                .build();
        notification.setCreatedAt(Instant.now());

        when(notificationRepository.findByUserIdOrderByCreatedAtDesc(userId)).thenReturn(List.of(notification));

        List<NotificationResponse> responses = notificationService.getUserNotifications(userId);

        assertThat(responses).hasSize(1);
        assertThat(responses.getFirst().actionUrl()).isEqualTo("/app/ipo?tab=APPLIED");
        assertThat(responses.getFirst().type()).isEqualTo(NotificationType.IPO_ALLOTMENT);
    }

    @Test
    void shouldMarkNotificationAsReadOnlyForOwner() {
        UUID ownerId = UUID.randomUUID();
        UUID otherUserId = UUID.randomUUID();
        UUID notifId = UUID.randomUUID();

        Notification notification = Notification.builder()
                .id(notifId)
                .userId(ownerId)
                .message("Test")
                .type(NotificationType.ORDER_FILLED)
                .isRead(false)
                .build();

        when(notificationRepository.findById(notifId)).thenReturn(Optional.of(notification));

        notificationService.markAsRead(notifId, otherUserId);
        assertThat(notification.isRead()).isFalse();
        verify(notificationRepository, never()).save(any());

        notificationService.markAsRead(notifId, ownerId);
        assertThat(notification.isRead()).isTrue();
        verify(notificationRepository).save(notification);
    }

    @Test
    void shouldClearAllNotificationsForUser() {
        UUID userId = UUID.randomUUID();
        List<Notification> notifications = List.of(
                Notification.builder().id(UUID.randomUUID()).userId(userId).message("One").type(NotificationType.ORDER_FILLED).build()
        );

        when(notificationRepository.findByUserIdOrderByCreatedAtDesc(userId)).thenReturn(notifications);

        notificationService.clearAll(userId);

        verify(notificationRepository).deleteAll(notifications);
    }
}