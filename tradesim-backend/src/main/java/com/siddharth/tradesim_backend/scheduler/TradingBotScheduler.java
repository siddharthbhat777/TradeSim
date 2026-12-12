package com.siddharth.tradesim_backend.scheduler;

import com.siddharth.tradesim_backend.bot.model.BotSimulationConfig;
import com.siddharth.tradesim_backend.bot.service.TradingBotEngine;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.concurrent.atomic.AtomicBoolean;

@Slf4j
@Component
@RequiredArgsConstructor
public class TradingBotScheduler {
    private final TradingBotEngine tradingBotEngine;
    private final AtomicBoolean running = new AtomicBoolean(false);
    private volatile Instant lastRunAt = Instant.EPOCH;

    @Value("${tradesim.bot.trading-scheduler-enabled:true}")
    private boolean schedulerEnabled;

    @Scheduled(fixedDelay = 1000, initialDelay = 5000)
    public void pollTradingBots() {
        if (!schedulerEnabled) {
            return;
        }

        if (!running.compareAndSet(false, true)) {
            return;
        }

        try {
            BotSimulationConfig config = tradingBotEngine.loadOrDefaultConfig();
            if (!config.isTradingBotsEnabled()) {
                return;
            }

            int intervalSeconds = Math.max(1, config.getTickIntervalSeconds());
            Instant now = Instant.now();
            if (now.isBefore(lastRunAt.plusSeconds(intervalSeconds))) {
                return;
            }

            lastRunAt = now;
            tradingBotEngine.runTick();
        } catch (Exception e) {
            log.warn("Trading bot tick encountered an error: {}", e.getMessage());
        } finally {
            running.set(false);
        }
    }
}