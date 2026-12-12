package com.siddharth.tradesim_backend.bot;

import com.siddharth.tradesim_backend.bot.model.dto.SimulationStatusResponse;
import com.siddharth.tradesim_backend.bot.model.dto.UpdateSimulationConfigRequest;
import com.siddharth.tradesim_backend.bot.service.BotSimulationAdminService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("admin/simulation")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class BotAdminController {
    private final BotSimulationAdminService simulationAdminService;

    @GetMapping("status")
    public ResponseEntity<SimulationStatusResponse> getStatus() {
        return ResponseEntity.ok(simulationAdminService.getStatus());
    }

    @PutMapping("config")
    public ResponseEntity<SimulationStatusResponse> updateConfig(@Valid @RequestBody UpdateSimulationConfigRequest request) {
        return ResponseEntity.ok(simulationAdminService.updateConfig(request));
    }

    @PostMapping("corporate-cycle/trigger")
    public ResponseEntity<SimulationStatusResponse> triggerCorporateCycle() {
        return ResponseEntity.ok(simulationAdminService.triggerCorporateCycle());
    }
}