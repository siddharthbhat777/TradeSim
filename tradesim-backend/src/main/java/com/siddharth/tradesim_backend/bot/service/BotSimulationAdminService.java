package com.siddharth.tradesim_backend.bot.service;

import com.siddharth.tradesim_backend.auth.repository.AuthRepository;
import com.siddharth.tradesim_backend.bot.enums.BotArchetype;
import com.siddharth.tradesim_backend.bot.enums.VisibilityMode;
import com.siddharth.tradesim_backend.bot.model.BotSimulationConfig;
import com.siddharth.tradesim_backend.bot.model.dto.SimulationStatusResponse;
import com.siddharth.tradesim_backend.bot.model.dto.UpdateSimulationConfigRequest;
import com.siddharth.tradesim_backend.bot.repository.BotProfileRepository;
import com.siddharth.tradesim_backend.bot.repository.BotSimulationConfigRepository;
import com.siddharth.tradesim_backend.notification.NotificationService;
import com.siddharth.tradesim_backend.order.enums.OrderStatus;
import com.siddharth.tradesim_backend.order.repository.OrderRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class BotSimulationAdminService {
    private static final List<OrderStatus> ACTIVE_ORDER_STATUSES = List.of(OrderStatus.OPEN, OrderStatus.PARTIALLY_FILLED);

    private final BotSimulationConfigRepository configRepository;
    private final BotProfileRepository botProfileRepository;
    private final AuthRepository authRepository;
    private final OrderRepository orderRepository;
    private final CorporateBotEngine corporateBotEngine;
    private final NotificationService notificationService;

    @Transactional(readOnly = true)
    public SimulationStatusResponse getStatus() {
        BotSimulationConfig config = configRepository.findByConfigKey(BotSimulationConfig.DEFAULT_KEY)
                .orElseGet(() -> BotSimulationConfig.builder()
                        .configKey(BotSimulationConfig.DEFAULT_KEY)
                        .build());

        return buildStatusResponse(config);
    }

    @Transactional
    public SimulationStatusResponse updateConfig(UpdateSimulationConfigRequest request) {
        BotSimulationConfig config = configRepository.findByConfigKey(BotSimulationConfig.DEFAULT_KEY)
                .orElseGet(() -> BotSimulationConfig.builder()
                        .configKey(BotSimulationConfig.DEFAULT_KEY)
                        .build());

        VisibilityMode previousMode = config.getVisibilityMode() != null ? config.getVisibilityMode() : VisibilityMode.ALL;

        if (request.visibilityMode() != null) {
            config.setVisibilityMode(request.visibilityMode());
        }
        if (request.tradingBotsEnabled() != null) {
            config.setTradingBotsEnabled(request.tradingBotsEnabled());
        }
        if (request.corporateBotsEnabled() != null) {
            config.setCorporateBotsEnabled(request.corporateBotsEnabled());
        }
        if (request.ignoreMarketHours() != null) {
            config.setIgnoreMarketHours(request.ignoreMarketHours());
        }
        if (request.tickIntervalSeconds() != null) {
            config.setTickIntervalSeconds(request.tickIntervalSeconds());
        }
        if (request.volatilityMultiplier() != null) {
            config.setVolatilityMultiplier(request.volatilityMultiplier());
        }
        if (request.marketRegime() != null) {
            config.setMarketRegime(request.marketRegime());
        }

        BotSimulationConfig saved = configRepository.save(config);

        if (request.visibilityMode() != null && request.visibilityMode() != previousMode) {
            notificationService.publishAdminSync("VISIBILITY_UPDATE");
        }

        return buildStatusResponse(saved);
    }

    public SimulationStatusResponse triggerCorporateCycle() {
        corporateBotEngine.runCorporateCycle();
        return getStatus();
    }

    private SimulationStatusResponse buildStatusResponse(BotSimulationConfig config) {
        long mm = botProfileRepository.countByArchetype(BotArchetype.MARKET_MAKER);
        long tf = botProfileRepository.countByArchetype(BotArchetype.TREND_FOLLOWER);
        long mr = botProfileRepository.countByArchetype(BotArchetype.MEAN_REVERTER);
        long rn = botProfileRepository.countByArchetype(BotArchetype.RETAIL_NOISE);
        long corp = botProfileRepository.countByArchetype(BotArchetype.CORPORATE_PRIMARY)
                + botProfileRepository.countByArchetype(BotArchetype.CORPORATE_MANAGER);
        long total = authRepository.countByBotTrue();
        long activeOrders = orderRepository.countBotOrdersByStatusIn(ACTIVE_ORDER_STATUSES);

        return new SimulationStatusResponse(
                config.getVisibilityMode() != null ? config.getVisibilityMode() : VisibilityMode.ALL,
                config.isTradingBotsEnabled(),
                config.isCorporateBotsEnabled(),
                config.isIgnoreMarketHours(),
                config.getTickIntervalSeconds(),
                config.getVolatilityMultiplier(),
                config.getMarketRegime(),
                total,
                mm,
                tf,
                mr,
                rn,
                corp,
                activeOrders
        );
    }
}