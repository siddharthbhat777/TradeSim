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
import com.siddharth.tradesim_backend.order.enums.OrderType;
import com.siddharth.tradesim_backend.order.enums.TimeInForce;
import com.siddharth.tradesim_backend.order.model.dto.OrderRequest;
import com.siddharth.tradesim_backend.order.service.OrderService;
import com.siddharth.tradesim_backend.stock.model.Stock;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.concurrent.ThreadLocalRandom;

@Component
@RequiredArgsConstructor
public class TrendFollowerStrategy implements TradingBotStrategy {
    private final OrderService orderService;
    private final BotMarketMemory marketMemory;

    @Override
    public BotArchetype supportedArchetype() {
        return BotArchetype.TREND_FOLLOWER;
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
        BigDecimal currentPrice = book.midPrice();
        if (currentPrice == null || currentPrice.compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }

        BigDecimal shortMa = marketMemory.movingAverage(stock.getId(), 5, currentPrice);
        BigDecimal longMa = marketMemory.movingAverage(stock.getId(), 20, currentPrice);

        double momentum = longMa.compareTo(BigDecimal.ZERO) > 0
                ? (shortMa.doubleValue() - longMa.doubleValue()) / longMa.doubleValue()
                : 0.0;

        double regimeBoost = switch (config.getMarketRegime()) {
            case BULL_RUN -> 0.004;
            case FLASH_CRASH -> -0.005;
            case HIGH_VOLATILITY -> ThreadLocalRandom.current().nextDouble(-0.004, 0.004);
            case NORMAL -> ThreadLocalRandom.current().nextDouble(-0.0012, 0.0012);
        };

        double signal = momentum + regimeBoost;
        if (Math.abs(signal) < 0.0012) {
            return;
        }

        OrderSide side = signal > 0 ? OrderSide.BUY : OrderSide.SELL;

        BigDecimal fundamentalAnchor = marketMemory.anchorPrice(stock.getId(), currentPrice);
        double anchorDeviation = fundamentalAnchor.compareTo(BigDecimal.ZERO) > 0
                ? (currentPrice.doubleValue() - fundamentalAnchor.doubleValue()) / fundamentalAnchor.doubleValue()
                : 0.0;

        double upperCap = switch (config.getMarketRegime()) {
            case BULL_RUN -> 0.35;
            case HIGH_VOLATILITY -> 0.20;
            case FLASH_CRASH -> 0.10;
            case NORMAL -> 0.12;
        };

        double lowerCap = switch (config.getMarketRegime()) {
            case FLASH_CRASH -> -0.35;
            case HIGH_VOLATILITY -> -0.20;
            case BULL_RUN -> -0.10;
            case NORMAL -> -0.12;
        };

        if (side == OrderSide.BUY && anchorDeviation > upperCap) {
            return;
        }
        if (side == OrderSide.SELL && anchorDeviation < lowerCap) {
            return;
        }

        if (side == OrderSide.SELL && account.availableShares() <= 0) {
            return;
        }

        int maxQty = Math.max(5, bot.getMaxOrderQuantity());
        int qty = ThreadLocalRandom.current().nextInt(Math.max(2, maxQty / 4), maxQty + 1);
        if (side == OrderSide.SELL) {
            qty = Math.min(qty, account.availableShares());
            if (qty <= 0) {
                return;
            }
        }

        if (side == OrderSide.BUY) {
            if (book.bestAsk() == null) {
                return;
            }
            BigDecimal aggressivePrice = BotPricingUtil.clampToPriceBand(
                    stock,
                    book.bestAsk().multiply(new BigDecimal("1.0020"))
            );
            orderService.createBotOrder(
                    bot.getUserId(),
                    new OrderRequest(
                            stock.getId(),
                            qty,
                            OrderSide.BUY,
                            OrderType.LIMIT,
                            TimeInForce.IOC,
                            aggressivePrice,
                            account.fundingCurrency()
                    ),
                    config.isIgnoreMarketHours()
            );
        } else {
            if (book.bestBid() == null) {
                return;
            }
            BigDecimal aggressivePrice = BotPricingUtil.clampToPriceBand(
                    stock,
                    book.bestBid().multiply(new BigDecimal("0.9980"))
            );
            orderService.createBotOrder(
                    bot.getUserId(),
                    new OrderRequest(
                            stock.getId(),
                            qty,
                            OrderSide.SELL,
                            OrderType.LIMIT,
                            TimeInForce.IOC,
                            aggressivePrice,
                            account.fundingCurrency()
                    ),
                    config.isIgnoreMarketHours()
            );
        }
    }
}