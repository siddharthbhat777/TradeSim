package com.siddharth.tradesim_backend.candle.repository;

import com.siddharth.tradesim_backend.candle.enums.CandleInterval;
import com.siddharth.tradesim_backend.candle.model.StockCandle;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface StockCandleRepository extends JpaRepository<StockCandle, UUID> {
    Optional<StockCandle> findByStockIdAndIntervalAndBucketStart(UUID stockId, CandleInterval interval, Instant bucketStart);
    List<StockCandle> findByStockIdAndIntervalOrderByBucketStartDesc(UUID stockId, CandleInterval interval, Pageable pageable);
    List<StockCandle> findByStockIdInAndIntervalOrderByBucketStartAsc(List<UUID> stockIds, CandleInterval interval);
    boolean existsByStockIdAndInterval(UUID stockId, CandleInterval interval);
}