package com.siddharth.tradesim_backend.bot.strategy;

import com.siddharth.tradesim_backend.bot.enums.BotArchetype;
import com.siddharth.tradesim_backend.bot.enums.MarketRegime;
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
            case BULL_RUN -> 0.008;
            case FLASH_CRASH -> -0.010;
            case HIGH_VOLATILITY -> ThreadLocalRandom.current().nextDouble(-0.006, 0.006);
            case NORMAL -> ThreadLocalRandom.current().nextDouble(-0.0015, 0.0015);
        };

        double signal = momentum + regimeBoost;
        if (Math.abs(signal) < 0.0012) {
            return;
        }

        OrderSide side = signal > 0 ? OrderSide.BUY : OrderSide.SELL;

        if (side == OrderSide.SELL && account.availableShares() <= 0) {
            if (config.getMarketRegime() == MarketRegime.FLASH_CRASH) {
                return;
            }
            side = OrderSide.BUY;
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
                    book.bestAsk().multiply(new BigDecimal("1.0025"))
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
                    book.bestBid().multiply(new BigDecimal("0.9975"))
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