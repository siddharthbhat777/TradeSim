package com.siddharth.tradesim_backend.bot;

import com.siddharth.tradesim_backend.bot.model.dto.GovernanceDecision;
import com.siddharth.tradesim_backend.bot.service.CorporateGovernanceEvaluator;
import com.siddharth.tradesim_backend.exchange.model.Exchange;
import com.siddharth.tradesim_backend.listing.model.ListingCapTableEntry;
import com.siddharth.tradesim_backend.listing.model.ListingRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class CorporateGovernanceEvaluatorTest {

    private CorporateGovernanceEvaluator evaluator;
    private Exchange nse;

    @BeforeEach
    void setUp() {
        evaluator = new CorporateGovernanceEvaluator();
        nse = Exchange.builder().id(UUID.randomUUID()).code("NSE").currency("INR").build();
    }

    @Test
    void shouldApproveCompliantListingDraft() {
        ListingRequest request = ListingRequest.builder()
                .symbol("DECAERO")
                .referencePrice(new BigDecimal("500.00"))
                .priceBandPercent(new BigDecimal("15.00"))
                .totalShares(100000)
                .capTable(List.of(
                        ListingCapTableEntry.builder().userId(UUID.randomUUID()).quantity(55000).build(),
                        ListingCapTableEntry.builder().userId(UUID.randomUUID()).quantity(45000).build()
                ))
                .build();

        GovernanceDecision decision = evaluator.evaluateListingDraft(request, nse, 2);

        assertThat(decision.approved()).isTrue();
        assertThat(decision.rejectionReason()).isNull();
    }

    @Test
    void shouldRejectExcessivePriceBandWithSpecificReason() {
        ListingRequest request = ListingRequest.builder()
                .symbol("DECAERO")
                .referencePrice(new BigDecimal("500.00"))
                .priceBandPercent(new BigDecimal("25.00"))
                .totalShares(100000)
                .build();

        GovernanceDecision decision = evaluator.evaluateListingDraft(request, nse, 2);

        assertThat(decision.approved()).isFalse();
        assertThat(decision.rejectionReason()).contains("25%").contains("20%");
    }

    @Test
    void shouldRejectConcentratedInsiderCapTable() {
        ListingRequest request = ListingRequest.builder()
                .symbol("DECAERO")
                .referencePrice(new BigDecimal("500.00"))
                .priceBandPercent(new BigDecimal("15.00"))
                .totalShares(100000)
                .capTable(List.of(
                        ListingCapTableEntry.builder().userId(UUID.randomUUID()).quantity(85000).build(),
                        ListingCapTableEntry.builder().userId(UUID.randomUUID()).quantity(15000).build()
                ))
                .build();

        GovernanceDecision decision = evaluator.evaluateListingDraft(request, nse, 2);

        assertThat(decision.approved()).isFalse();
        assertThat(decision.rejectionReason()).contains("85.0%").contains("75%");
    }

    @Test
    void shouldRejectReferencePriceBelowValuationFloor() {
        ListingRequest request = ListingRequest.builder()
                .symbol("DECAERO")
                .referencePrice(new BigDecimal("10.00"))
                .priceBandPercent(new BigDecimal("10.00"))
                .totalShares(100000)
                .build();

        GovernanceDecision decision = evaluator.evaluateListingDraft(request, nse, 2);

        assertThat(decision.approved()).isFalse();
        assertThat(decision.rejectionReason()).contains("50.00 INR");
    }
}