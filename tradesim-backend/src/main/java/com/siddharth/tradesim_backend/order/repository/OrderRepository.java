package com.siddharth.tradesim_backend.order.repository;

import com.siddharth.tradesim_backend.order.enums.OrderStatus;
import com.siddharth.tradesim_backend.order.model.Order;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface OrderRepository extends JpaRepository<Order, UUID> {
    List<Order> findByStatusIn(Collection<OrderStatus> statuses);

    List<Order> findByStockIdAndStatusIn(UUID stockId, List<OrderStatus> statuses);

    List<Order> findByUserIdAndStatusIn(UUID userId, List<OrderStatus> statuses);

    List<Order> findByUserIdInAndStatusIn(Collection<UUID> userIds, Collection<OrderStatus> statuses);

    List<Order> findByUserIdAndStockIdAndStatusIn(UUID userId, UUID stockId, List<OrderStatus> statuses);

    List<Order> findByStatusInAndExpiresAtLessThanEqual(Collection<OrderStatus> statuses, Instant expiresAt);

    List<Order> findByUserIdOrderByCreatedAtDesc(UUID userId);

    @Query("SELECT COUNT(o) FROM Order o WHERE o.status IN :statuses AND o.userId IN (SELECT u.id FROM User u WHERE u.bot = true)")
    long countBotOrdersByStatusIn(@Param("statuses") Collection<OrderStatus> statuses);
}