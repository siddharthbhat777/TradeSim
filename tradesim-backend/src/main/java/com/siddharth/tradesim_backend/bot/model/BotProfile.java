package com.siddharth.tradesim_backend.bot.model;

import com.siddharth.tradesim_backend.bot.enums.BotArchetype;
import com.siddharth.tradesim_backend.common.auditing.AuditableEntity;
import jakarta.persistence.*;
import lombok.*;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.math.BigDecimal;
import java.util.UUID;

@Entity
@EntityListeners(AuditingEntityListener.class)
@Table(
        name = "bot_profiles",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_bot_profile_user", columnNames = "user_id")
        },
        indexes = {
                @Index(name = "idx_bot_profile_archetype", columnList = "archetype"),
                @Index(name = "idx_bot_profile_company", columnList = "managed_company_id")
        }
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class BotProfile extends AuditableEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(updatable = false, nullable = false)
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private BotArchetype archetype;

    @Column(nullable = false, length = 10)
    private String preferredCurrency;

    @Column(nullable = false, precision = 5, scale = 2)
    @Builder.Default
    private BigDecimal riskAppetite = new BigDecimal("0.50");

    @Column(nullable = false, precision = 5, scale = 3)
    @Builder.Default
    private BigDecimal maxSpreadPercent = new BigDecimal("0.350");

    @Column(nullable = false)
    @Builder.Default
    private int maxOrderQuantity = 50;

    @Column(name = "managed_company_id")
    private UUID managedCompanyId;

    @Column(nullable = false)
    @Builder.Default
    private boolean active = true;
}