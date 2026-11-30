package com.siddharth.tradesim_backend.notification;

import com.siddharth.tradesim_backend.auth.model.User;
import com.siddharth.tradesim_backend.auth.repository.AuthRepository;
import com.siddharth.tradesim_backend.notification.enums.NotificationType;
import com.siddharth.tradesim_backend.notification.model.Notification;
import com.siddharth.tradesim_backend.notification.model.dto.NotificationResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class NotificationService {
    private final NotificationRepository notificationRepository;
    private final SimpMessagingTemplate messagingTemplate;
    private final AuthRepository authRepository;

    @Transactional
    public void notifyUser(UUID userId, String message, String referenceId, NotificationType type, String actionUrl) {
        authRepository.findById(userId)
                .filter(user -> !user.isBot())
                .ifPresent(user -> sendNotification(user, message, referenceId, type, actionUrl));
    }

    public void publishAdminSync(String type) {
        String payload = "{\"type\": \"" + type + "\"}";
        runAfterCommit(() -> messagingTemplate.convertAndSend("/topic/admin-sync", payload));
    }

    private void sendNotification(User user, String message, String referenceId, NotificationType type, String actionUrl) {
        Notification notif = Notification.builder()
                .userId(user.getId())
                .message(message)
                .referenceId(referenceId)
                .actionUrl(actionUrl)
                .type(type)
                .build();

        Notification saved = notificationRepository.save(notif);
        NotificationResponse dto = new NotificationResponse(
                saved.getId(),
                saved.getMessage(),
                saved.getReferenceId(),
                saved.getActionUrl(),
                saved.getType(),
                saved.isRead(),
                saved.getCreatedAt()
        );

        String username = user.getUsername();
        runAfterCommit(() -> messagingTemplate.convertAndSendToUser(username, "/queue/alerts", dto));
    }

    private void runAfterCommit(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }

    @Transactional(readOnly = true)
    public List<NotificationResponse> getUserNotifications(UUID userId) {
        return notificationRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .map(n -> new NotificationResponse(
                        n.getId(),
                        n.getMessage(),
                        n.getReferenceId(),
                        n.getActionUrl(),
                        n.getType(),
                        n.isRead(),
                        n.getCreatedAt()
                ))
                .toList();
    }

    @Transactional
    public void markAsRead(UUID id, UUID userId) {
        notificationRepository.findById(id).ifPresent(n -> {
            if (n.getUserId().equals(userId)) {
                n.setRead(true);
                notificationRepository.save(n);
            }
        });
    }

    @Transactional
    public void clearAll(UUID userId) {
        List<Notification> notifications = notificationRepository.findByUserIdOrderByCreatedAtDesc(userId);
        notificationRepository.deleteAll(notifications);
    }
}