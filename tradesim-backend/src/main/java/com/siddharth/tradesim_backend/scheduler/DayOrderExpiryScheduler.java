package com.siddharth.tradesim_backend.scheduler;

import com.siddharth.tradesim_backend.notification.NotificationService;
import com.siddharth.tradesim_backend.notification.enums.NotificationType;
import com.siddharth.tradesim_backend.order.enums.OrderStatus;
import com.siddharth.tradesim_backend.order.model.Order;
import com.siddharth.tradesim_backend.order.repository.OrderRepository;
import com.siddharth.tradesim_backend.order.service.OrderLifecycleService;
import com.siddharth.tradesim_backend.stock.StockRepository;
import com.siddharth.tradesim_backend.stock.model.Stock;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.List;

@Slf4j
@Component
@RequiredArgsConstructor
public class DayOrderExpiryScheduler {
    private final OrderRepository orderRepository;
    private final OrderLifecycleService orderLifecycleService;
    private final StockRepository stockRepository;
    private final NotificationService notificationService;

    @Scheduled(fixedDelay = 30000)
    public void cancelExpiredDayOrders() {
        List<Order> expiredOrders = orderRepository.findByStatusInAndExpiresAtLessThanEqual(
                List.of(OrderStatus.OPEN, OrderStatus.PARTIALLY_FILLED),
                Instant.now()
        );

        for (Order order : expiredOrders) {
            try {
                orderLifecycleService.cancelOrder(order);
                String symbol = stockRepository.findById(order.getStockId())
                        .map(Stock::getSymbol)
                        .orElse("stock");
                notificationService.notifyUser(
                        order.getUserId(),
                        "Your DAY " + order.getSide() + " order for " + symbol + " expired at market close and was automatically cancelled.",
                        order.getId().toString(),
                        NotificationType.ORDER_CANCELLED,
                        "/app/order"
                );
            } catch (Exception e) {
                log.error("Failed to expire order {}", order.getId(), e);
            }
        }
    }
}