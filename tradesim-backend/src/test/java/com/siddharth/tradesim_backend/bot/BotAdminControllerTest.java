package com.siddharth.tradesim_backend.bot;

import com.siddharth.tradesim_backend.auth.enums.AccountStatus;
import com.siddharth.tradesim_backend.auth.enums.Role;
import com.siddharth.tradesim_backend.auth.model.User;
import com.siddharth.tradesim_backend.auth.model.UserPrincipal;
import com.siddharth.tradesim_backend.bot.enums.MarketRegime;
import com.siddharth.tradesim_backend.bot.enums.VisibilityMode;
import com.siddharth.tradesim_backend.bot.model.dto.SimulationStatusResponse;
import com.siddharth.tradesim_backend.bot.model.dto.UpdateSimulationConfigRequest;
import com.siddharth.tradesim_backend.bot.service.BotSimulationAdminService;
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
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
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
class BotAdminControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private BotSimulationAdminService simulationAdminService;

    @Autowired
    private ObjectMapper objectMapper;

    private SimulationStatusResponse sampleStatus(VisibilityMode mode) {
        return new SimulationStatusResponse(
                mode,
                true,
                true,
                true,
                3,
                BigDecimal.ONE,
                MarketRegime.NORMAL,
                24,
                3,
                3,
                3,
                3,
                12,
                18
        );
    }

    private UsernamePasswordAuthenticationToken authFor(Role role) {
        User user = User.builder()
                .id(UUID.randomUUID())
                .username(role.name().toLowerCase())
                .password("password")
                .role(role)
                .accountStatus(AccountStatus.ACTIVE)
                .build();
        UserPrincipal principal = new UserPrincipal(user);
        return new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());
    }

    @Test
    void adminShouldFetchSimulationStatus() throws Exception {
        when(simulationAdminService.getStatus()).thenReturn(sampleStatus(VisibilityMode.ALL));

        mockMvc.perform(get("/admin/simulation/status").with(authentication(authFor(Role.ADMIN))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.visibilityMode").value("ALL"))
                .andExpect(jsonPath("$.totalBots").value(24))
                .andExpect(jsonPath("$.activeBotOrders").value(18));
    }

    @Test
    void nonAdminShouldNotAccessSimulationStatus() throws Exception {
        mockMvc.perform(get("/admin/simulation/status").with(authentication(authFor(Role.USER))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("ACCESS_DENIED"));
    }

    @Test
    void adminShouldUpdateVisibilityAndSimulationConfig() throws Exception {
        UpdateSimulationConfigRequest request = new UpdateSimulationConfigRequest(
                VisibilityMode.HUMANS_ONLY,
                true,
                false,
                true,
                1,
                new BigDecimal("2.00"),
                MarketRegime.BULL_RUN
        );

        when(simulationAdminService.updateConfig(any(UpdateSimulationConfigRequest.class)))
                .thenReturn(new SimulationStatusResponse(
                        VisibilityMode.HUMANS_ONLY,
                        true,
                        false,
                        true,
                        1,
                        new BigDecimal("2.00"),
                        MarketRegime.BULL_RUN,
                        24, 3, 3, 3, 3, 12, 18
                ));

        mockMvc.perform(put("/admin/simulation/config")
                        .with(authentication(authFor(Role.ADMIN)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.visibilityMode").value("HUMANS_ONLY"))
                .andExpect(jsonPath("$.marketRegime").value("BULL_RUN"))
                .andExpect(jsonPath("$.tickIntervalSeconds").value(1));
    }

    @Test
    void adminShouldTriggerCorporateCycle() throws Exception {
        when(simulationAdminService.triggerCorporateCycle()).thenReturn(sampleStatus(VisibilityMode.ALL));

        mockMvc.perform(post("/admin/simulation/corporate-cycle/trigger").with(authentication(authFor(Role.ADMIN))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.corporateBotCount").value(12));

        verify(simulationAdminService).triggerCorporateCycle();
    }
}