package com.siddharth.tradesim_backend.auth.model.dto;

import com.siddharth.tradesim_backend.auth.enums.Role;
import com.siddharth.tradesim_backend.company.enums.CompanyRepresentativeAssignmentRole;
import com.siddharth.tradesim_backend.wallet.enums.MultiCurrencyStatus;

import java.util.UUID;

public record DemoAccountSummaryResponse(
        UUID userId,
        String fullName,
        String username,
        Role role,
        String countryCode,
        String baseCurrency,
        MultiCurrencyStatus multiCurrencyStatus,
        int activePositionsCount,
        int openOrdersCount,
        String companyName,
        String companyCode,
        CompanyRepresentativeAssignmentRole companyAssignmentRole
) {
}