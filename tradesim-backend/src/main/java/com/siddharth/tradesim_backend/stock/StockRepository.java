package com.siddharth.tradesim_backend.stock;

import com.siddharth.tradesim_backend.stock.enums.StockStatus;
import com.siddharth.tradesim_backend.stock.model.Stock;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface StockRepository extends JpaRepository<Stock, UUID> {
    boolean existsBySymbol(String symbol);
    Optional<Stock> findBySymbolIgnoreCase(String symbol);
    List<Stock> findByExchangeId(UUID exchangeId);
    List<Stock> findByCompanyId(UUID companyId);
    List<Stock> findByStatus(StockStatus status);
}