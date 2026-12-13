package com.siddharth.tradesim_backend.bot.strategy;

import com.siddharth.tradesim_backend.bot.enums.BotArchetype;
import com.siddharth.tradesim_backend.bot.model.BotProfile;
import com.siddharth.tradesim_backend.bot.model.BotSimulationConfig;
import com.siddharth.tradesim_backend.bot.model.dto.BotAccountSnapshot;
import com.siddharth.tradesim_backend.bot.model.dto.OrderBookSnapshot;
import com.siddharth.tradesim_backend.bot.service.BotMarketMemory;
import com.siddharth.tradesim_backend.bot.service.BotPricingUtil;
import com.siddharth.tradesim_backend.exchange.model.Exchange;
import com.siddharth.tradesim_backend.order.enums.OrderSide;
import com.siddharth.tradesim_backend.order.enums.OrderStatus;
import com.siddharth.tradesim_backend.order.enums.OrderType;
import com.siddharth.tradesim_backend.order.enums.TimeInForce;
import com.siddharth.tradesim_backend.order.model.Order;
import com.siddharth.tradesim_backend.order.model.dto.OrderRequest;
import com.siddharth.tradesim_backend.order.repository.OrderRepository;
import com.siddharth.tradesim_backend.order.service.OrderLifecycleService;
import com.siddharth.tradesim_backend.order.service.OrderService;
import com.siddharth.tradesim_backend.stock.model.Stock;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.concurrent.ThreadLocalRandom;

@Component
@RequiredArgsConstructor
public class MarketMakerStrategy implements TradingBotStrategy {
    private static final List<OrderStatus> ACTIVE_STATUSES = List.of(OrderStatus.OPEN, OrderStatus.PARTIALLY_FILLED);
    private static final int TARGET_INVENTORY = 5000;

    private final OrderRepository orderRepository;
    private final OrderLifecycleService orderLifecycleService;
    private final OrderService orderService;
    private final BotMarketMemory marketMemory;

    @Override
    public BotArchetype supportedArchetype() {
        return BotArchetype.MARKET_MAKER;
    }

    @Override
    public void execute(
            BotProfile bot,
            Stock stock,
            Exchange exchange,
            BotSimulationConfig config,
            OrderBookSnapshot book,
            BotAccountSnapshot account
    ) {
        List<Order> restingOrders = orderRepository.findByUserIdAndStockIdAndStatusIn(bot.getUserId(), stock.getId(), ACTIVE_STATUSES);
        for (Order resting : restingOrders) {
            orderLifecycleService.cancelOrder(resting);
        }

        BigDecimal anchor = book.midPrice();
        if (anchor == null || anchor.compareTo(BigDecimal.ZERO) <= 0) {
            anchor = stock.getLastTradedPrice();
        }
        if (anchor == null || anchor.compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }

        BigDecimal fundamentalAnchor = marketMemory.anchorPrice(stock.getId(), anchor);
        double anchorDeviation = fundamentalAnchor.compareTo(BigDecimal.ZERO) > 0
                ? (anchor.doubleValue() - fundamentalAnchor.doubleValue()) / fundamentalAnchor.doubleValue()
                : 0.0;

        double targetRegimeOffset = switch (config.getMarketRegime()) {
            case BULL_RUN -> 0.18;
            case FLASH_CRASH -> -0.18;
            case HIGH_VOLATILITY, NORMAL -> 0.0;
        };

        double excessDeviation = anchorDeviation - targetRegimeOffset;
        double anchorPull = Math.max(-0.004, Math.min(0.004, -excessDeviation * 0.04));

        double baseSpreadPct = bot.getMaxSpreadPercent().doubleValue() / 100.0;
        double volatility = marketMemory.recentVolatilityFraction(stock.getId());
        double volMult = config.getVolatilityMultiplier() != null ? config.getVolatilityMultiplier().doubleValue() : 1.0;

        double regimeSpreadBoost = switch (config.getMarketRegime()) {
            case HIGH_VOLATILITY -> 1.6;
            case FLASH_CRASH -> 1.8;
            case BULL_RUN -> 1.1;
            case NORMAL -> 1.0;
        };

        double halfSpread = Math.max(0.0012, (baseSpreadPct + volatility * 0.4) * volMult * regimeSpreadBoost * 0.5);

        double inventoryDelta = (account.totalShares() - TARGET_INVENTORY) / (double) TARGET_INVENTORY;
        double inventorySkew = Math.max(-0.0015, Math.min(0.0015, -inventoryDelta * 0.001));

        double regimeDrift = switch (config.getMarketRegime()) {
            case BULL_RUN -> anchorDeviation < 0.25 ? 0.0008 : 0.0;
            case FLASH_CRASH -> anchorDeviation > -0.25 ? -0.0010 : 0.0;
            case HIGH_VOLATILITY -> ThreadLocalRandom.current().nextDouble(-0.0025, 0.0025);
            case NORMAL -> ThreadLocalRandom.current().nextDouble(-0.0006, 0.0006);
        };

        BigDecimal adjustedMid = anchor.multiply(BigDecimal.valueOf(1.0 + inventorySkew + regimeDrift + anchorPull));
        BigDecimal rawBid = adjustedMid.multiply(BigDecimal.valueOf(1.0 - halfSpread));
        BigDecimal rawAsk = adjustedMid.multiply(BigDecimal.valueOf(1.0 + halfSpread));

        BigDecimal bidPrice = BotPricingUtil.clampToPriceBand(stock, rawBid);
        BigDecimal askPrice = BotPricingUtil.clampToPriceBand(stock, rawAsk);

        if (askPrice.compareTo(bidPrice) <= 0) {
            askPrice = BotPricingUtil.clampToPriceBand(stock, bidPrice.add(new BigDecimal("0.05")));
        }

        int maxQty = Math.max(10, bot.getMaxOrderQuantity());
        int bidQty = ThreadLocalRandom.current().nextInt(Math.max(5, maxQty / 3), maxQty + 1);
        int askQty = ThreadLocalRandom.current().nextInt(Math.max(5, maxQty / 3), maxQty + 1);

        if (bidPrice.compareTo(BigDecimal.ZERO) > 0) {
            orderService.createBotOrder(
                    bot.getUserId(),
                    new OrderRequest(
                            stock.getId(),
                            bidQty,
                            OrderSide.BUY,
                            OrderType.LIMIT,
                            TimeInForce.GTC,
                            bidPrice.setScale(2, RoundingMode.HALF_UP),
                            account.fundingCurrency()
                    ),
                    config.isIgnoreMarketHours()
            );
        }

        int sellableQty = Math.min(askQty, account.availableShares());
        if (sellableQty >= 1 && askPrice.compareTo(bidPrice) > 0) {
            orderService.createBotOrder(
                    bot.getUserId(),
                    new OrderRequest(
                            stock.getId(),
                            sellableQty,
                            OrderSide.SELL,
                            OrderType.LIMIT,
                            TimeInForce.GTC,
                            askPrice.setScale(2, RoundingMode.HALF_UP),
                            account.fundingCurrency()
                    ),
                    config.isIgnoreMarketHours()
            );
        }
    }
}