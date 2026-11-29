package com.siddharth.tradesim_backend.scheduler;

import com.siddharth.tradesim_backend.notification.NotificationService;
import com.siddharth.tradesim_backend.notification.enums.NotificationType;
import com.siddharth.tradesim_backend.order.enums.OrderSide;
import com.siddharth.tradesim_backend.order.enums.OrderStatus;
import com.siddharth.tradesim_backend.order.enums.OrderType;
import com.siddharth.tradesim_backend.order.enums.TimeInForce;
import com.siddharth.tradesim_backend.order.model.Order;
import com.siddharth.tradesim_backend.order.repository.OrderRepository;
import com.siddharth.tradesim_backend.order.service.OrderLifecycleService;
import com.siddharth.tradesim_backend.stock.StockRepository;
import com.siddharth.tradesim_backend.stock.model.Stock;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DayOrderExpirySchedulerTest {

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private OrderLifecycleService orderLifecycleService;

    @Mock
    private StockRepository stockRepository;

    @Mock
    private NotificationService notificationService;

    @InjectMocks
    private DayOrderExpiryScheduler scheduler;

    @Test
    void shouldCancelExpiredOrdersAndNotifyUsers() {
        UUID stockIdOne = UUID.randomUUID();
        UUID stockIdTwo = UUID.randomUUID();

        Order openOrder = Order.builder()
                .id(UUID.randomUUID())
                .userId(UUID.randomUUID())
                .stockId(stockIdOne)
                .side(OrderSide.BUY)
                .orderType(OrderType.LIMIT)
                .timeInForce(TimeInForce.DAY)
                .quantity(10)
                .remainingQuantity(10)
                .status(OrderStatus.OPEN)
                .expiresAt(Instant.now().minusSeconds(5))
                .build();

        Order partialOrder = Order.builder()
                .id(UUID.randomUUID())
                .userId(UUID.randomUUID())
                .stockId(stockIdTwo)
                .side(OrderSide.SELL)
                .orderType(OrderType.MARKET)
                .timeInForce(TimeInForce.DAY)
                .quantity(10)
                .remainingQuantity(5)
                .status(OrderStatus.PARTIALLY_FILLED)
                .expiresAt(Instant.now().minusSeconds(5))
                .build();

        when(orderRepository.findByStatusInAndExpiresAtLessThanEqual(eq(List.of(OrderStatus.OPEN, OrderStatus.PARTIALLY_FILLED)), any(Instant.class))).thenReturn(List.of(openOrder, partialOrder));
        when(stockRepository.findById(stockIdOne)).thenReturn(Optional.of(Stock.builder().id(stockIdOne).symbol("AAPL").build()));
        when(stockRepository.findById(stockIdTwo)).thenReturn(Optional.of(Stock.builder().id(stockIdTwo).symbol("TSLA").build()));

        scheduler.cancelExpiredDayOrders();

        verify(orderLifecycleService, times(1)).cancelOrder(openOrder);
        verify(orderLifecycleService, times(1)).cancelOrder(partialOrder);
        verify(notificationService).notifyUser(
                eq(openOrder.getUserId()),
                eq("Your DAY BUY order for AAPL expired at market close and was automatically cancelled."),
                eq(openOrder.getId().toString()),
                eq(NotificationType.ORDER_CANCELLED),
                eq("/app/order")
        );
        verify(notificationService).notifyUser(
                eq(partialOrder.getUserId()),
                eq("Your DAY SELL order for TSLA expired at market close and was automatically cancelled."),
                eq(partialOrder.getId().toString()),
                eq(NotificationType.ORDER_CANCELLED),
                eq("/app/order")
        );
    }
}