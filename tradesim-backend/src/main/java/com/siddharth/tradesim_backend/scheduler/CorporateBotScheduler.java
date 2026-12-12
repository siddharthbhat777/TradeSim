package com.siddharth.tradesim_backend.scheduler;

import com.siddharth.tradesim_backend.bot.service.CorporateBotEngine;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.concurrent.atomic.AtomicBoolean;

@Slf4j
@Component
@RequiredArgsConstructor
public class CorporateBotScheduler {
    private final CorporateBotEngine corporateBotEngine;
    private final AtomicBoolean running = new AtomicBoolean(false);

    @Value("${tradesim.bot.corporate-scheduler-enabled:true}")
    private boolean schedulerEnabled;

    @Scheduled(fixedDelay = 15000, initialDelay = 10000)
    public void pollCorporateBots() {
        if (!schedulerEnabled) {
            return;
        }

        if (!running.compareAndSet(false, true)) {
            return;
        }

        try {
            corporateBotEngine.runCorporateCycle();
        } catch (Exception e) {
            log.warn("Corporate bot cycle encountered an error: {}", e.getMessage());
        } finally {
            running.set(false);
        }
    }
}