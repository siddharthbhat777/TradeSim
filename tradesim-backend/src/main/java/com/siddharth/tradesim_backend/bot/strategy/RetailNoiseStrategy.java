package com.siddharth.tradesim_backend.bot.strategy;

import com.siddharth.tradesim_backend.bot.enums.BotArchetype;
import com.siddharth.tradesim_backend.bot.model.BotProfile;
import com.siddharth.tradesim_backend.bot.model.BotSimulationConfig;
import com.siddharth.tradesim_backend.bot.model.dto.BotAccountSnapshot;
import com.siddharth.tradesim_backend.bot.model.dto.OrderBookSnapshot;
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
public class RetailNoiseStrategy implements TradingBotStrategy {
    private final OrderService orderService;

    @Override
    public BotArchetype supportedArchetype() {
        return BotArchetype.RETAIL_NOISE;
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
        ThreadLocalRandom rng = ThreadLocalRandom.current();
        if (rng.nextDouble() > 0.65) {
            return;
        }

        double buyProbability = switch (config.getMarketRegime()) {
            case BULL_RUN -> 0.75;
            case FLASH_CRASH -> 0.25;
            case HIGH_VOLATILITY -> 0.50;
            case NORMAL -> 0.52;
        };

        OrderSide side = rng.nextDouble() < buyProbability ? OrderSide.BUY : OrderSide.SELL;

        if (side == OrderSide.SELL && account.availableShares() <= 0) {
            side = OrderSide.BUY;
        }

        int maxQty = Math.max(4, bot.getMaxOrderQuantity());
        double volMult = config.getVolatilityMultiplier() != null ? config.getVolatilityMultiplier().doubleValue() : 1.0;
        int upperBound = Math.max(3, (int) Math.round(maxQty * Math.min(2.0, volMult)));
        int qty = rng.nextInt(1, upperBound + 1);

        if (side == OrderSide.SELL) {
            qty = Math.min(qty, account.availableShares());
            if (qty <= 0) {
                return;
            }
        }

        boolean useMarketOrder = rng.nextDouble() < 0.60;

        if (side == OrderSide.BUY) {
            if (book.bestAsk() == null) {
                return;
            }
            if (useMarketOrder) {
                orderService.createBotOrder(
                        bot.getUserId(),
                        new OrderRequest(
                                stock.getId(),
                                qty,
                                OrderSide.BUY,
                                OrderType.MARKET,
                                TimeInForce.IOC,
                                null,
                                account.fundingCurrency()
                        ),
                        config.isIgnoreMarketHours()
                );
            } else {
                double noise = rng.nextDouble(-0.001, 0.003);
                BigDecimal limitPrice = BotPricingUtil.clampToPriceBand(
                        stock,
                        book.bestAsk().multiply(BigDecimal.valueOf(1.0 + noise))
                );
                orderService.createBotOrder(
                        bot.getUserId(),
                        new OrderRequest(
                                stock.getId(),
                                qty,
                                OrderSide.BUY,
                                OrderType.LIMIT,
                                TimeInForce.IOC,
                                limitPrice,
                                account.fundingCurrency()
                        ),
                        config.isIgnoreMarketHours()
                );
            }
        } else {
            if (book.bestBid() == null) {
                return;
            }
            if (useMarketOrder) {
                orderService.createBotOrder(
                        bot.getUserId(),
                        new OrderRequest(
                                stock.getId(),
                                qty,
                                OrderSide.SELL,
                                OrderType.MARKET,
                                TimeInForce.IOC,
                                null,
                                account.fundingCurrency()
                        ),
                        config.isIgnoreMarketHours()
                );
            } else {
                double noise = rng.nextDouble(-0.003, 0.001);
                BigDecimal limitPrice = BotPricingUtil.clampToPriceBand(
                        stock,
                        book.bestBid().multiply(BigDecimal.valueOf(1.0 + noise))
                );
                orderService.createBotOrder(
                        bot.getUserId(),
                        new OrderRequest(
                                stock.getId(),
                                qty,
                                OrderSide.SELL,
                                OrderType.LIMIT,
                                TimeInForce.IOC,
                                limitPrice,
                                account.fundingCurrency()
                        ),
                        config.isIgnoreMarketHours()
                );
            }
        }
    }
}