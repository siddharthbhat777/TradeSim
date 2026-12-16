package com.siddharth.tradesim_backend.bot.service;

import com.siddharth.tradesim_backend.bot.model.dto.GovernanceDecision;
import com.siddharth.tradesim_backend.exchange.model.Exchange;
import com.siddharth.tradesim_backend.listing.model.ListingCapTableEntry;
import com.siddharth.tradesim_backend.listing.model.ListingRequest;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

@Service
public class CorporateGovernanceEvaluator {
    private static final BigDecimal MAX_INITIAL_PRICE_BAND = new BigDecimal("20.00");
    private static final BigDecimal INR_MIN_PRICE = new BigDecimal("50.00");
    private static final BigDecimal INR_MAX_PRICE = new BigDecimal("25000.00");
    private static final BigDecimal USD_MIN_PRICE = new BigDecimal("5.00");
    private static final BigDecimal USD_MAX_PRICE = new BigDecimal("2500.00");
    private static final int MIN_TOTAL_SHARES = 10000;
    private static final double MAX_SINGLE_INSIDER_SHARE_PCT = 75.0;

    public GovernanceDecision evaluateListingDraft(
            ListingRequest request,
            Exchange exchange,
            int activeRepresentativeCount
    ) {
        if (request.getPriceBandPercent() != null
                && request.getPriceBandPercent().compareTo(MAX_INITIAL_PRICE_BAND) > 0) {
            return GovernanceDecision.reject(
                    "Board risk policy caps initial listing price bands at 20%. Requested "
                            + request.getPriceBandPercent().stripTrailingZeros().toPlainString()
                            + "% exceeds corporate governance threshold."
            );
        }

        String currency = (exchange != null && exchange.getCurrency() != null && !exchange.getCurrency().isBlank())
                ? exchange.getCurrency()
                : "INR";
        boolean isInr = "INR".equalsIgnoreCase(currency);
        BigDecimal minPrice = isInr ? INR_MIN_PRICE : USD_MIN_PRICE;
        BigDecimal maxPrice = isInr ? INR_MAX_PRICE : USD_MAX_PRICE;

        if (request.getReferencePrice() != null) {
            if (request.getReferencePrice().compareTo(minPrice) < 0) {
                return GovernanceDecision.reject(
                        "Reference price of " + request.getReferencePrice().setScale(2, RoundingMode.HALF_UP) + " " + currency
                                + " falls below board minimum listing valuation floor (" + minPrice.setScale(2, RoundingMode.HALF_UP) + " " + currency + ")."
                );
            }
            if (request.getReferencePrice().compareTo(maxPrice) > 0) {
                return GovernanceDecision.reject(
                        "Reference price of " + request.getReferencePrice().setScale(2, RoundingMode.HALF_UP) + " " + currency
                                + " exceeds comparable initial listing valuation ceiling (" + maxPrice.setScale(2, RoundingMode.HALF_UP) + " " + currency + "). Please revise pricing."
                );
            }
        }

        if (request.getTotalShares() != null && request.getTotalShares() < MIN_TOTAL_SHARES) {
            return GovernanceDecision.reject(
                    "Proposed total share issuance of " + request.getTotalShares()
                            + " shares is below the board minimum liquidity threshold of " + MIN_TOTAL_SHARES + " shares."
            );
        }

        List<ListingCapTableEntry> capTable = request.getCapTable();
        if (request.getTotalShares() != null && capTable != null && !capTable.isEmpty() && activeRepresentativeCount >= 2) {
            int maxSingleAllocation = capTable.stream()
                    .mapToInt(ListingCapTableEntry::getQuantity)
                    .max()
                    .orElse(0);

            double singlePct = (maxSingleAllocation * 100.0) / request.getTotalShares();
            if (singlePct > MAX_SINGLE_INSIDER_SHARE_PCT) {
                BigDecimal formattedPct = BigDecimal.valueOf(singlePct).setScale(1, RoundingMode.HALF_UP);
                return GovernanceDecision.reject(
                        "Cap table concentration violation: a single insider holds " + formattedPct
                                + "% of total shares, exceeding the 75% board governance cap for multi-executive companies."
                );
            }
        }

        return GovernanceDecision.approve();
    }
}