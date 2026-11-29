package com.siddharth.tradesim_backend.scheduler;

import com.siddharth.tradesim_backend.forex.service.ForexIntegrationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class ForexScheduler {
    private final ForexIntegrationService forexIntegrationService;

    @EventListener(ApplicationReadyEvent.class)
    @Scheduled(cron = "0 0 * * * *")
    public void scheduleForexRateSync() {
        try {
            forexIntegrationService.fetchAndStoreExchangeRates();
        } catch (Exception e) {
            log.warn("Failed to sync forex rates from external API. Continuing with cached rates: {}", e.getMessage());
        }
    }
}