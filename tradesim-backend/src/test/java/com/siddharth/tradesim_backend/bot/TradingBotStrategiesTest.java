package com.siddharth.tradesim_backend.bot;

import com.siddharth.tradesim_backend.bot.enums.BotArchetype;
import com.siddharth.tradesim_backend.bot.enums.MarketRegime;
import com.siddharth.tradesim_backend.bot.model.BotProfile;
import com.siddharth.tradesim_backend.bot.model.BotSimulationConfig;
import com.siddharth.tradesim_backend.bot.model.dto.BotAccountSnapshot;
import com.siddharth.tradesim_backend.bot.model.dto.OrderBookSnapshot;
import com.siddharth.tradesim_backend.bot.service.BotMarketMemory;
import com.siddharth.tradesim_backend.bot.service.BotPricingUtil;
import com.siddharth.tradesim_backend.bot.strategy.MarketMakerStrategy;
import com.siddharth.tradesim_backend.bot.strategy.MeanReverterStrategy;
import com.siddharth.tradesim_backend.bot.strategy.TrendFollowerStrategy;
import com.siddharth.tradesim_backend.candle.repository.StockCandleRepository;
import com.siddharth.tradesim_backend.exchange.model.Exchange;
import com.siddharth.tradesim_backend.order.enums.OrderSide;
import com.siddharth.tradesim_backend.order.enums.OrderStatus;
import com.siddharth.tradesim_backend.order.model.Order;
import com.siddharth.tradesim_backend.order.model.dto.OrderRequest;
import com.siddharth.tradesim_backend.order.repository.OrderRepository;
import com.siddharth.tradesim_backend.order.service.OrderLifecycleService;
import com.siddharth.tradesim_backend.order.service.OrderService;
import com.siddharth.tradesim_backend.stock.model.Stock;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TradingBotStrategiesTest {

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private OrderLifecycleService orderLifecycleService;

    @Mock
    private OrderService orderService;

    @Mock
    private StockCandleRepository stockCandleRepository;

    private BotMarketMemory marketMemory;
    private Stock stock;
    private Exchange exchange;
    private BotSimulationConfig config;

    @BeforeEach
    void setUp() {
        marketMemory = new BotMarketMemory(stockCandleRepository);
        stock = Stock.builder()
                .id(UUID.randomUUID())
                .symbol("AAPL")
                .exchangeId(UUID.randomUUID())
                .lastTradedPrice(new BigDecimal("200.0000"))
                .priceBandPercent(new BigDecimal("20.0000"))
                .build();
        exchange = Exchange.builder()
                .id(stock.getExchangeId())
                .code("NASDAQ")
                .currency("USD")
                .build();
        config = BotSimulationConfig.builder()
                .tradingBotsEnabled(true)
                .ignoreMarketHours(true)
                .volatilityMultiplier(BigDecimal.ONE)
                .marketRegime(MarketRegime.NORMAL)
                .build();
    }

    @Test
    void shouldClampPricesStrictlyInsidePriceBand() {
        BigDecimal clampedHigh = BotPricingUtil.clampToPriceBand(stock, new BigDecimal("500.00"));
        BigDecimal clampedLow = BotPricingUtil.clampToPriceBand(stock, new BigDecimal("50.00"));

        assertThat(clampedHigh).isEqualByComparingTo("234.00");
        assertThat(clampedLow).isEqualByComparingTo("166.00");
    }

    @Test
    void marketMakerShouldCancelStaleOrdersAndPlacePairedQuotes() {
        MarketMakerStrategy strategy = new MarketMakerStrategy(orderRepository, orderLifecycleService, orderService, marketMemory);
        UUID botUserId = UUID.randomUUID();
        BotProfile bot = BotProfile.builder()
                .userId(botUserId)
                .archetype(BotArchetype.MARKET_MAKER)
                .maxSpreadPercent(new BigDecimal("0.400"))
                .maxOrderQuantity(50)
                .build();

        Order staleOrder = Order.builder().id(UUID.randomUUID()).userId(botUserId).stockId(stock.getId()).status(OrderStatus.OPEN).build();
        when(orderRepository.findByUserIdAndStockIdAndStatusIn(eq(botUserId), eq(stock.getId()), any())).thenReturn(List.of(staleOrder));

        OrderBookSnapshot book = new OrderBookSnapshot(new BigDecimal("199.50"), new BigDecimal("200.50"), 1, 1, new BigDecimal("200.00"));
        BotAccountSnapshot account = new BotAccountSnapshot("USD", 5000, 5000);

        strategy.execute(bot, stock, exchange, config, book, account);

        verify(orderLifecycleService).cancelOrder(staleOrder);

        ArgumentCaptor<OrderRequest> captor = ArgumentCaptor.forClass(OrderRequest.class);
        verify(orderService, times(2)).createBotOrder(eq(botUserId), captor.capture(), eq(true));

        List<OrderRequest> requests = captor.getAllValues();
        OrderRequest buy = requests.stream().filter(r -> r.side() == OrderSide.BUY).findFirst().orElseThrow();
        OrderRequest sell = requests.stream().filter(r -> r.side() == OrderSide.SELL).findFirst().orElseThrow();

        assertThat(buy.limitPrice()).isLessThan(sell.limitPrice());
        assertThat(buy.fundingCurrency()).isEqualTo("USD");
    }

    @Test
    void marketMakerShouldPullQuotesDownWhenPriceDriftsFarAboveAnchor() {
        when(stockCandleRepository.findByStockIdAndIntervalOrderByBucketStartDesc(eq(stock.getId()), any(), any()))
                .thenReturn(List.of());
        marketMemory.recordPrice(stock.getId(), new BigDecimal("200.00"));

        Stock driftedStock = Stock.builder()
                .id(stock.getId())
                .symbol("AAPL")
                .exchangeId(stock.getExchangeId())
                .lastTradedPrice(new BigDecimal("300.0000"))
                .priceBandPercent(new BigDecimal("20.0000"))
                .build();

        MarketMakerStrategy strategy = new MarketMakerStrategy(orderRepository, orderLifecycleService, orderService, marketMemory);
        UUID botUserId = UUID.randomUUID();
        BotProfile bot = BotProfile.builder()
                .userId(botUserId)
                .archetype(BotArchetype.MARKET_MAKER)
                .maxSpreadPercent(new BigDecimal("0.400"))
                .maxOrderQuantity(50)
                .build();

        when(orderRepository.findByUserIdAndStockIdAndStatusIn(eq(botUserId), eq(stock.getId()), any())).thenReturn(List.of());

        OrderBookSnapshot book = new OrderBookSnapshot(new BigDecimal("299.50"), new BigDecimal("300.50"), 1, 1, new BigDecimal("300.00"));
        BotAccountSnapshot account = new BotAccountSnapshot("USD", 5000, 5000);

        strategy.execute(bot, driftedStock, exchange, config, book, account);

        ArgumentCaptor<OrderRequest> captor = ArgumentCaptor.forClass(OrderRequest.class);
        verify(orderService, times(2)).createBotOrder(eq(botUserId), captor.capture(), eq(true));

        OrderRequest buy = captor.getAllValues().stream().filter(r -> r.side() == OrderSide.BUY).findFirst().orElseThrow();
        OrderRequest sell = captor.getAllValues().stream().filter(r -> r.side() == OrderSide.SELL).findFirst().orElseThrow();
        BigDecimal quotedMid = buy.limitPrice().add(sell.limitPrice()).divide(BigDecimal.valueOf(2), 4, RoundingMode.HALF_UP);

        assertThat(quotedMid).isLessThan(new BigDecimal("300.00"));
    }

    @Test
    void trendFollowerShouldBuyOnUptrendMomentum() {
        when(stockCandleRepository.findByStockIdAndIntervalOrderByBucketStartDesc(eq(stock.getId()), any(), any()))
                .thenReturn(List.of());

        for (int i = 0; i < 15; i++) {
            marketMemory.recordPrice(stock.getId(), new BigDecimal("190.00"));
        }
        for (int i = 0; i < 5; i++) {
            marketMemory.recordPrice(stock.getId(), new BigDecimal("205.00"));
        }

        TrendFollowerStrategy strategy = new TrendFollowerStrategy(orderService, marketMemory);
        UUID botUserId = UUID.randomUUID();
        BotProfile bot = BotProfile.builder()
                .userId(botUserId)
                .archetype(BotArchetype.TREND_FOLLOWER)
                .maxOrderQuantity(40)
                .build();

        OrderBookSnapshot book = new OrderBookSnapshot(new BigDecimal("204.50"), new BigDecimal("205.50"), 2, 2, new BigDecimal("205.00"));
        BotAccountSnapshot account = new BotAccountSnapshot("USD", 100, 100);

        strategy.execute(bot, stock, exchange, config, book, account);

        ArgumentCaptor<OrderRequest> captor = ArgumentCaptor.forClass(OrderRequest.class);
        verify(orderService).createBotOrder(eq(botUserId), captor.capture(), eq(true));
        assertThat(captor.getValue().side()).isEqualTo(OrderSide.BUY);
    }

    @Test
    void trendFollowerShouldNotFlipSellSignalToBuyWhenOutOfShares() {
        when(stockCandleRepository.findByStockIdAndIntervalOrderByBucketStartDesc(eq(stock.getId()), any(), any()))
                .thenReturn(List.of());

        for (int i = 0; i < 15; i++) {
            marketMemory.recordPrice(stock.getId(), new BigDecimal("205.00"));
        }
        for (int i = 0; i < 5; i++) {
            marketMemory.recordPrice(stock.getId(), new BigDecimal("190.00"));
        }

        TrendFollowerStrategy strategy = new TrendFollowerStrategy(orderService, marketMemory);
        UUID botUserId = UUID.randomUUID();
        BotProfile bot = BotProfile.builder()
                .userId(botUserId)
                .archetype(BotArchetype.TREND_FOLLOWER)
                .maxOrderQuantity(40)
                .build();

        OrderBookSnapshot book = new OrderBookSnapshot(new BigDecimal("189.50"), new BigDecimal("190.50"), 2, 2, new BigDecimal("190.00"));
        BotAccountSnapshot emptyAccount = new BotAccountSnapshot("USD", 0, 0);

        strategy.execute(bot, stock, exchange, config, book, emptyAccount);

        verifyNoInteractions(orderService);
    }

    @Test
    void trendFollowerShouldStopChasingAboveAnchorCap() {
        when(stockCandleRepository.findByStockIdAndIntervalOrderByBucketStartDesc(eq(stock.getId()), any(), any()))
                .thenReturn(List.of());

        marketMemory.recordPrice(stock.getId(), new BigDecimal("200.00"));
        for (int i = 0; i < 14; i++) {
            marketMemory.recordPrice(stock.getId(), new BigDecimal("220.00"));
        }
        for (int i = 0; i < 5; i++) {
            marketMemory.recordPrice(stock.getId(), new BigDecimal("240.00"));
        }

        TrendFollowerStrategy strategy = new TrendFollowerStrategy(orderService, marketMemory);
        UUID botUserId = UUID.randomUUID();
        BotProfile bot = BotProfile.builder()
                .userId(botUserId)
                .archetype(BotArchetype.TREND_FOLLOWER)
                .maxOrderQuantity(40)
                .build();

        OrderBookSnapshot book = new OrderBookSnapshot(new BigDecimal("239.50"), new BigDecimal("240.50"), 2, 2, new BigDecimal("240.00"));
        BotAccountSnapshot account = new BotAccountSnapshot("USD", 100, 100);

        strategy.execute(bot, stock, exchange, config, book, account);

        verifyNoInteractions(orderService);
    }

    @Test
    void meanReverterShouldBuySharpDipBelowRollingMean() {
        when(stockCandleRepository.findByStockIdAndIntervalOrderByBucketStartDesc(eq(stock.getId()), any(), any()))
                .thenReturn(List.of());

        for (int i = 0; i < 20; i++) {
            marketMemory.recordPrice(stock.getId(), new BigDecimal("200.00"));
        }

        MeanReverterStrategy strategy = new MeanReverterStrategy(orderService, marketMemory);
        UUID botUserId = UUID.randomUUID();
        BotProfile bot = BotProfile.builder()
                .userId(botUserId)
                .archetype(BotArchetype.MEAN_REVERTER)
                .maxOrderQuantity(40)
                .build();

        OrderBookSnapshot book = new OrderBookSnapshot(new BigDecimal("192.00"), new BigDecimal("193.00"), 2, 2, new BigDecimal("192.50"));
        BotAccountSnapshot account = new BotAccountSnapshot("USD", 100, 100);

        strategy.execute(bot, stock, exchange, config, book, account);

        ArgumentCaptor<OrderRequest> captor = ArgumentCaptor.forClass(OrderRequest.class);
        verify(orderService).createBotOrder(eq(botUserId), captor.capture(), eq(true));
        assertThat(captor.getValue().side()).isEqualTo(OrderSide.BUY);
    }

    @Test
    void meanReverterShouldSellDriftedPriceAboveFundamentalAnchor() {
        when(stockCandleRepository.findByStockIdAndIntervalOrderByBucketStartDesc(eq(stock.getId()), any(), any()))
                .thenReturn(List.of());

        marketMemory.recordPrice(stock.getId(), new BigDecimal("200.00"));
        for (int i = 0; i < 25; i++) {
            marketMemory.recordPrice(stock.getId(), new BigDecimal("240.00"));
        }

        MeanReverterStrategy strategy = new MeanReverterStrategy(orderService, marketMemory);
        UUID botUserId = UUID.randomUUID();
        BotProfile bot = BotProfile.builder()
                .userId(botUserId)
                .archetype(BotArchetype.MEAN_REVERTER)
                .maxOrderQuantity(40)
                .build();

        OrderBookSnapshot book = new OrderBookSnapshot(new BigDecimal("239.50"), new BigDecimal("240.50"), 2, 2, new BigDecimal("240.00"));
        BotAccountSnapshot account = new BotAccountSnapshot("USD", 100, 100);

        strategy.execute(bot, stock, exchange, config, book, account);

        ArgumentCaptor<OrderRequest> captor = ArgumentCaptor.forClass(OrderRequest.class);
        verify(orderService).createBotOrder(eq(botUserId), captor.capture(), eq(true));
        assertThat(captor.getValue().side()).isEqualTo(OrderSide.SELL);
    }
}