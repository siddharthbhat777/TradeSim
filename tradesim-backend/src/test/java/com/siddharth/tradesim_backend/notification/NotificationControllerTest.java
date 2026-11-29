package com.siddharth.tradesim_backend.notification;

import com.siddharth.tradesim_backend.auth.enums.AccountStatus;
import com.siddharth.tradesim_backend.auth.enums.Role;
import com.siddharth.tradesim_backend.auth.model.User;
import com.siddharth.tradesim_backend.auth.model.UserPrincipal;
import com.siddharth.tradesim_backend.notification.enums.NotificationType;
import com.siddharth.tradesim_backend.notification.model.dto.NotificationResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class NotificationControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private NotificationService notificationService;

    @Test
    void authenticatedUserShouldFetchOwnNotifications() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID notificationId = UUID.randomUUID();
        UserPrincipal principal = createPrincipal(userId, Role.USER);

        NotificationResponse response = new NotificationResponse(
                notificationId,
                "Your BUY order for 5 share(s) of AAPL has been completely filled at 150.00 USD.",
                "ord-1",
                "/app/order",
                NotificationType.ORDER_FILLED,
                false,
                Instant.now()
        );

        when(notificationService.getUserNotifications(userId)).thenReturn(List.of(response));

        mockMvc.perform(get("/notifications")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(notificationId.toString()))
                .andExpect(jsonPath("$[0].type").value("ORDER_FILLED"))
                .andExpect(jsonPath("$[0].actionUrl").value("/app/order"))
                .andExpect(jsonPath("$[0].isRead").value(false));
    }

    @Test
    void authenticatedUserShouldMarkNotificationAsRead() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID notificationId = UUID.randomUUID();
        UserPrincipal principal = createPrincipal(userId, Role.USER);

        mockMvc.perform(put("/notifications/{id}/read", notificationId)
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()))))
                .andExpect(status().isOk());

        verify(notificationService).markAsRead(notificationId, userId);
    }

    @Test
    void authenticatedUserShouldClearAllNotifications() throws Exception {
        UUID userId = UUID.randomUUID();
        UserPrincipal principal = createPrincipal(userId, Role.COMPANY_REPRESENTATIVE);

        mockMvc.perform(delete("/notifications/clear")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()))))
                .andExpect(status().isOk());

        verify(notificationService).clearAll(userId);
    }

    @Test
    void unauthenticatedRequestShouldBeRejected() throws Exception {
        mockMvc.perform(get("/notifications"))
                .andExpect(status().isUnauthorized());
    }

    private UserPrincipal createPrincipal(UUID userId, Role role) {
        User user = User.builder()
                .id(userId)
                .username("sid")
                .password("password")
                .role(role)
                .accountStatus(AccountStatus.ACTIVE)
                .build();
        return new UserPrincipal(user);
    }
}