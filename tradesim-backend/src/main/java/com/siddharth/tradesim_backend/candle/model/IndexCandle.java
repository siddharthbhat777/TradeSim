package com.siddharth.tradesim_backend.candle.model;

import com.siddharth.tradesim_backend.candle.enums.CandleInterval;
import com.siddharth.tradesim_backend.common.auditing.AuditableEntity;
import jakarta.persistence.*;
import lombok.*;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@EntityListeners(AuditingEntityListener.class)
@Table(
        name = "index_candles",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_index_candle_bucket", columnNames = {"index_id", "candle_interval", "bucket_start"})
        },
        indexes = {
                @Index(name = "idx_index_candle_lookup", columnList = "index_id, candle_interval, bucket_start")
        }
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class IndexCandle extends AuditableEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(updatable = false, nullable = false)
    private UUID id;

    @Column(name = "index_id", nullable = false)
    private UUID indexId;

    @Enumerated(EnumType.STRING)
    @Column(name = "candle_interval", nullable = false, length = 20)
    private CandleInterval interval;

    @Column(name = "bucket_start", nullable = false)
    private Instant bucketStart;

    @Column(name = "open_price", nullable = false, precision = 19, scale = 4)
    private BigDecimal open;

    @Column(name = "high_price", nullable = false, precision = 19, scale = 4)
    private BigDecimal high;

    @Column(name = "low_price", nullable = false, precision = 19, scale = 4)
    private BigDecimal low;

    @Column(name = "close_price", nullable = false, precision = 19, scale = 4)
    private BigDecimal close;
}