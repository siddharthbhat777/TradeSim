package com.siddharth.tradesim_backend.bot.repository;

import com.siddharth.tradesim_backend.bot.model.BotSimulationConfig;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface BotSimulationConfigRepository extends JpaRepository<BotSimulationConfig, UUID> {
    Optional<BotSimulationConfig> findByConfigKey(String configKey);
}