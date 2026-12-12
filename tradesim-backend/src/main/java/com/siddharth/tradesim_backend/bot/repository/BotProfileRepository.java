package com.siddharth.tradesim_backend.bot.repository;

import com.siddharth.tradesim_backend.bot.enums.BotArchetype;
import com.siddharth.tradesim_backend.bot.model.BotProfile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface BotProfileRepository extends JpaRepository<BotProfile, UUID> {
    Optional<BotProfile> findByUserId(UUID userId);
    List<BotProfile> findByArchetypeAndActiveTrue(BotArchetype archetype);
    List<BotProfile> findByArchetypeInAndActiveTrue(List<BotArchetype> archetypes);
    List<BotProfile> findByManagedCompanyIdAndActiveTrue(UUID companyId);
    long countByArchetype(BotArchetype archetype);
}