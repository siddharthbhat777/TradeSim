package com.siddharth.tradesim_backend.bot.model;

import com.siddharth.tradesim_backend.bot.enums.MarketRegime;
import com.siddharth.tradesim_backend.bot.enums.VisibilityMode;
import com.siddharth.tradesim_backend.common.auditing.AuditableEntity;
import jakarta.persistence.*;
import lombok.*;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.math.BigDecimal;
import java.util.UUID;

@Entity
@EntityListeners(AuditingEntityListener.class)
@Table(
        name = "bot_simulation_config",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_bot_sim_config_key", columnNames = "config_key")
        }
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class BotSimulationConfig extends AuditableEntity {
    public static final String DEFAULT_KEY = "DEFAULT";

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(updatable = false, nullable = false)
    private UUID id;

    @Column(name = "config_key", nullable = false, length = 40)
    @Builder.Default
    private String configKey = DEFAULT_KEY;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20, columnDefinition = "varchar(20) default 'ALL'")
    @Builder.Default
    private VisibilityMode visibilityMode = VisibilityMode.ALL;

    @Column(nullable = false)
    @Builder.Default
    private boolean tradingBotsEnabled = true;

    @Column(nullable = false)
    @Builder.Default
    private boolean corporateBotsEnabled = true;

    @Column(nullable = false)
    @Builder.Default
    private boolean ignoreMarketHours = true;

    @Column(nullable = false)
    @Builder.Default
    private int tickIntervalSeconds = 3;

    @Column(nullable = false, precision = 5, scale = 2)
    @Builder.Default
    private BigDecimal volatilityMultiplier = BigDecimal.ONE;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    @Builder.Default
    private MarketRegime marketRegime = MarketRegime.NORMAL;
}