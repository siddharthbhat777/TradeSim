package com.siddharth.tradesim_backend.auth.model.dto;

import jakarta.validation.constraints.NotNull;

import java.util.UUID;

public record DemoLoginRequest(
        @NotNull(message = "Demo user ID is required")
        UUID userId
) {
}