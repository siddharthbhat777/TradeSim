package com.siddharth.tradesim_backend.candle.repository;

import com.siddharth.tradesim_backend.candle.enums.CandleInterval;
import com.siddharth.tradesim_backend.candle.model.IndexCandle;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface IndexCandleRepository extends JpaRepository<IndexCandle, UUID> {
    Optional<IndexCandle> findByIndexIdAndIntervalAndBucketStart(UUID indexId, CandleInterval interval, Instant bucketStart);
    List<IndexCandle> findByIndexIdAndIntervalOrderByBucketStartDesc(UUID indexId, CandleInterval interval, Pageable pageable);
    boolean existsByIndexIdAndInterval(UUID indexId, CandleInterval interval);
}