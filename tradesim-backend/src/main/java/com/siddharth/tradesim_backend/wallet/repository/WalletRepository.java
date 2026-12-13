package com.siddharth.tradesim_backend.wallet.repository;

import com.siddharth.tradesim_backend.wallet.enums.MultiCurrencyStatus;
import com.siddharth.tradesim_backend.wallet.model.Wallet;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface WalletRepository extends JpaRepository<Wallet, UUID> {
    @EntityGraph(attributePaths = "buckets")
    Optional<Wallet> findByUserId(UUID userId);

    boolean existsByUserId(UUID userId);

    @EntityGraph(attributePaths = "buckets")
    List<Wallet> findByMultiCurrencyStatusOrderByCreatedAtAsc(MultiCurrencyStatus status);

    @EntityGraph(attributePaths = "buckets")
    List<Wallet> findByMultiCurrencyStatusOrderByCreatedAtDesc(MultiCurrencyStatus status);
}