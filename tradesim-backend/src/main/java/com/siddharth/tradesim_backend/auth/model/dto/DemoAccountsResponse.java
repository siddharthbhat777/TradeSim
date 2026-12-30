package com.siddharth.tradesim_backend.auth.model.dto;

import java.util.List;

public record DemoAccountsResponse(
        boolean enabled,
        List<DemoAccountSummaryResponse> accounts
) {
}