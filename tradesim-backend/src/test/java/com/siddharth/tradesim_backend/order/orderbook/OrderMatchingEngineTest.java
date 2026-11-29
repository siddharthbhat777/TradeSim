package com.siddharth.tradesim_backend.order.orderbook;

import com.siddharth.tradesim_backend.exchange.ExchangeRepository;
import com.siddharth.tradesim_backend.exchange.model.Exchange;
import com.siddharth.tradesim_backend.notification.NotificationService;
import com.siddharth.tradesim_backend.notification.enums.NotificationType;
import com.siddharth.tradesim_backend.order.enums.OrderSide;
import com.siddharth.tradesim_backend.order.enums.OrderStatus;
import com.siddharth.tradesim_backend.order.enums.OrderType;
import com.siddharth.tradesim_backend.order.enums.TimeInForce;
import com.siddharth.tradesim_backend.order.model.Order;
import com.siddharth.tradesim_backend.order.repository.FillRepository;
import com.siddharth.tradesim_backend.order.repository.OrderRepository;
import com.siddharth.tradesim_backend.portfolio.service.PortfolioService;
import com.siddharth.tradesim_backend.stock.StockRepository;
import com.siddharth.tradesim_backend.stock.model.Stock;
import com.siddharth.tradesim_backend.stock.service.MarketStateService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class OrderMatchingEngineTest {
    private OrderMatchingEngine engine;
    private OrderBookManager orderBookManager;
    private FillRepository fillRepository;
    private PortfolioService portfolioService;
    private MarketStateService marketStateService;
    private NotificationService notificationService;

    private UUID stockId;

    @BeforeEach
    void setup() {
        OrderRepository orderRepository = mock(OrderRepository.class);
        fillRepository = mock(FillRepository.class);
        portfolioService = mock(PortfolioService.class);
        marketStateService = mock(MarketStateService.class);
        StockRepository stockRepository = mock(StockRepository.class);
        ExchangeRepository exchangeRepository = mock(ExchangeRepository.class);
        notificationService = mock(NotificationService.class);

        orderBookManager = new OrderBookManager(orderRepository, Clock.fixed(Instant.parse("2026-04-18T10:00:00Z"), ZoneOffset.UTC));
        engine = new OrderMatchingEngine(
                orderBookManager,
                orderRepository,
                fillRepository,
                portfolioService,
                marketStateService,
                stockRepository,
                exchangeRepository,
                notificationService
        );

        stockId = UUID.randomUUID();
        UUID exchangeId = UUID.randomUUID();
        Stock stock = Stock.builder().id(stockId).symbol("AAPL").exchangeId(exchangeId).build();
        Exchange exchange = Exchange.builder().id(exchangeId).currency("USD").build();

        when(marketStateService.isWithinPriceBand(any(), any())).thenReturn(true);
        when(stockRepository.findById(stockId)).thenReturn(Optional.of(stock));
        when(exchangeRepository.findById(exchangeId)).thenReturn(Optional.of(exchange));
    }

    private Order createOrder(OrderSide side, OrderType type, int quantity, double price) {
        BigDecimal resolvedPrice = price == 0 ? null : BigDecimal.valueOf(price);

        Order order = Order.builder()
                .id(UUID.randomUUID())
                .userId(UUID.randomUUID())
                .stockId(stockId)
                .side(side)
                .orderType(type)
                .timeInForce(type == OrderType.LIMIT ? TimeInForce.DAY : TimeInForce.IOC)
                .quantity(quantity)
                .remainingQuantity(quantity)
                .limitPrice(resolvedPrice)
                .reservationPrice(side == OrderSide.BUY && resolvedPrice != null ? resolvedPrice : null)
                .bookPrice(type == OrderType.LIMIT ? resolvedPrice : null)
                .status(OrderStatus.OPEN)
                .build();

        ReflectionTestUtils.setField(order, "createdAt", Instant.now());
        return order;
    }

    @Test
    void shouldFullyMatchLimitOrders() {
        Order sell = createOrder(OrderSide.SELL, OrderType.LIMIT, 10, 100);
        orderBookManager.addOrder(sell);

        Order buy = createOrder(OrderSide.BUY, OrderType.LIMIT, 10, 100);
        orderBookManager.addOrder(buy);
        engine.match(buy);

        assertEquals(OrderStatus.FILLED, buy.getStatus());
        assertEquals(OrderStatus.FILLED, sell.getStatus());
        verify(fillRepository, times(1)).save(any());
        verify(portfolioService, times(1)).settleTrade(any());
        verify(notificationService).notifyUser(
                eq(buy.getUserId()),
                eq("Your BUY order for 10 share(s) of AAPL has been completely filled at 100.00 USD."),
                eq(buy.getId().toString()),
                eq(NotificationType.ORDER_FILLED),
                eq("/app/order")
        );
        verify(notificationService).notifyUser(
                eq(sell.getUserId()),
                eq("Your SELL order for 10 share(s) of AAPL has been completely filled at 100.00 USD."),
                eq(sell.getId().toString()),
                eq(NotificationType.ORDER_FILLED),
                eq("/app/order")
        );
    }

    @Test
    void shouldPartiallyFillOrder() {
        Order sell = createOrder(OrderSide.SELL, OrderType.LIMIT, 5, 100);
        orderBookManager.addOrder(sell);

        Order buy = createOrder(OrderSide.BUY, OrderType.LIMIT, 10, 100);
        orderBookManager.addOrder(buy);
        engine.match(buy);

        assertEquals(OrderStatus.PARTIALLY_FILLED, buy.getStatus());
        assertEquals(OrderStatus.FILLED, sell.getStatus());
        assertEquals(5, buy.getRemainingQuantity());
        verify(notificationService).notifyUser(
                eq(sell.getUserId()),
                eq("Your SELL order for 5 share(s) of AAPL has been completely filled at 100.00 USD."),
                eq(sell.getId().toString()),
                eq(NotificationType.ORDER_FILLED),
                eq("/app/order")
        );
        verify(notificationService, never()).notifyUser(eq(buy.getUserId()), anyString(), anyString(), any(), anyString());
    }

    @Test
    void shouldSuppressSellerNotificationDuringLiquidationMatch() {
        Order buy = createOrder(OrderSide.BUY, OrderType.LIMIT, 5, 100);
        orderBookManager.addOrder(buy);

        Order liquidationSell = createOrder(OrderSide.SELL, OrderType.MARKET, 5, 0);
        engine.matchForLiquidation(liquidationSell);

        assertEquals(OrderStatus.FILLED, buy.getStatus());
        assertEquals(OrderStatus.FILLED, liquidationSell.getStatus());
        verify(notificationService).notifyUser(
                eq(buy.getUserId()),
                eq("Your BUY order for 5 share(s) of AAPL has been completely filled at 100.00 USD."),
                eq(buy.getId().toString()),
                eq(NotificationType.ORDER_FILLED),
                eq("/app/order")
        );
        verify(notificationService, never()).notifyUser(eq(liquidationSell.getUserId()), anyString(), anyString(), any(), anyString());
    }

    @Test
    void shouldRespectPricePriority() {
        Order sell1 = createOrder(OrderSide.SELL, OrderType.LIMIT, 5, 100);
        Order sell2 = createOrder(OrderSide.SELL, OrderType.LIMIT, 5, 101);

        orderBookManager.addOrder(sell1);
        orderBookManager.addOrder(sell2);

        Order buy = createOrder(OrderSide.BUY, OrderType.LIMIT, 5, 105);
        orderBookManager.addOrder(buy);
        engine.match(buy);

        assertEquals(OrderStatus.FILLED, buy.getStatus());
        assertEquals(OrderStatus.FILLED, sell1.getStatus());
        assertEquals(OrderStatus.OPEN, sell2.getStatus());
    }

    @Test
    void shouldRespectTimePriority() throws InterruptedException {
        Order sell1 = createOrder(OrderSide.SELL, OrderType.LIMIT, 5, 100);
        Thread.sleep(1);
        Order sell2 = createOrder(OrderSide.SELL, OrderType.LIMIT, 5, 100);

        orderBookManager.addOrder(sell1);
        orderBookManager.addOrder(sell2);

        Order buy = createOrder(OrderSide.BUY, OrderType.LIMIT, 5, 100);
        orderBookManager.addOrder(buy);
        engine.match(buy);

        assertEquals(OrderStatus.FILLED, sell1.getStatus());
        assertEquals(OrderStatus.OPEN, sell2.getStatus());
    }

    @Test
    void shouldSweepMultiplePriceLevels() {
        Order sell1 = createOrder(OrderSide.SELL, OrderType.LIMIT, 5, 100);
        Order sell2 = createOrder(OrderSide.SELL, OrderType.LIMIT, 5, 101);

        orderBookManager.addOrder(sell1);
        orderBookManager.addOrder(sell2);

        Order buy = createOrder(OrderSide.BUY, OrderType.MARKET, 8, 0);
        MatchResult result = engine.match(buy);

        assertEquals(OrderStatus.FILLED, sell1.getStatus());
        assertEquals(OrderStatus.PARTIALLY_FILLED, sell2.getStatus());
        assertEquals(2, sell2.getRemainingQuantity());
        assertTrue(result.executedSomething());
        assertEquals(0, result.lastExecutionPrice().compareTo(BigDecimal.valueOf(101)));
    }

    @Test
    void shouldPreventSelfTrade() {
        UUID userId = UUID.randomUUID();

        Order sell = Order.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .stockId(stockId)
                .side(OrderSide.SELL)
                .orderType(OrderType.LIMIT)
                .timeInForce(TimeInForce.DAY)
                .quantity(10)
                .remainingQuantity(10)
                .limitPrice(BigDecimal.valueOf(100))
                .bookPrice(BigDecimal.valueOf(100))
                .status(OrderStatus.OPEN)
                .build();
        ReflectionTestUtils.setField(sell, "createdAt", Instant.now());

        orderBookManager.addOrder(sell);

        Order buy = Order.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .stockId(stockId)
                .side(OrderSide.BUY)
                .orderType(OrderType.LIMIT)
                .timeInForce(TimeInForce.DAY)
                .quantity(10)
                .remainingQuantity(10)
                .limitPrice(BigDecimal.valueOf(100))
                .reservationPrice(BigDecimal.valueOf(100))
                .bookPrice(BigDecimal.valueOf(100))
                .status(OrderStatus.OPEN)
                .build();
        ReflectionTestUtils.setField(buy, "createdAt", Instant.now());

        orderBookManager.addOrder(buy);
        engine.match(buy);

        assertEquals(OrderStatus.OPEN, buy.getStatus());
        assertEquals(OrderStatus.OPEN, sell.getStatus());
    }

    @Test
    void shouldStopMatchingIfPriceBandHit() {
        when(marketStateService.isWithinPriceBand(any(), any())).thenReturn(false);

        Order sell = createOrder(OrderSide.SELL, OrderType.LIMIT, 10, 100);
        orderBookManager.addOrder(sell);

        Order buy = createOrder(OrderSide.BUY, OrderType.LIMIT, 10, 100);
        orderBookManager.addOrder(buy);
        MatchResult result = engine.match(buy);

        assertTrue(result.priceBandHit());
        assertFalse(result.executedSomething());
    }

    @Test
    void shouldLeaveUnfilledFreshMarketOrderForServiceFinalization() {
        Order sell = createOrder(OrderSide.SELL, OrderType.LIMIT, 5, 100);
        orderBookManager.addOrder(sell);

        Order buy = createOrder(OrderSide.BUY, OrderType.MARKET, 10, 0);
        MatchResult result = engine.match(buy);

        assertEquals(OrderStatus.PARTIALLY_FILLED, buy.getStatus());
        assertEquals(5, buy.getRemainingQuantity());
        assertTrue(result.executedSomething());
        assertEquals(0, result.lastExecutionPrice().compareTo(BigDecimal.valueOf(100)));
        verify(fillRepository, times(1)).save(any());
    }
}