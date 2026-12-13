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
import java.math.RoundingMode;
import java.util.concurrent.ThreadLocalRandom;

@Component
@RequiredArgsConstructor
public class MeanReverterStrategy implements TradingBotStrategy {
    private static final BigDecimal HALF = new BigDecimal("0.50");

    private final OrderService orderService;
    private final BotMarketMemory marketMemory;

    @Override
    public BotArchetype supportedArchetype() {
        return BotArchetype.MEAN_REVERTER;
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

        BigDecimal rollingMean = marketMemory.movingAverage(stock.getId(), 30, currentPrice);
        if (rollingMean == null || rollingMean.compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }

        BigDecimal fundamentalAnchor = marketMemory.anchorPrice(stock.getId(), rollingMean);
        BigDecimal regimeMultiplier = switch (config.getMarketRegime()) {
            case BULL_RUN -> new BigDecimal("1.15");
            case FLASH_CRASH -> new BigDecimal("0.85");
            case HIGH_VOLATILITY, NORMAL -> BigDecimal.ONE;
        };
        BigDecimal targetAnchor = fundamentalAnchor.multiply(regimeMultiplier);
        BigDecimal fairValue = rollingMean.multiply(HALF)
                .add(targetAnchor.multiply(HALF))
                .setScale(4, RoundingMode.HALF_UP);

        if (fairValue.compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }

        double deviation = (currentPrice.doubleValue() - fairValue.doubleValue()) / fairValue.doubleValue();
        double triggerThreshold = 0.0025;

        if (Math.abs(deviation) < triggerThreshold) {
            return;
        }

        int maxQty = Math.max(5, bot.getMaxOrderQuantity());
        double intensity = Math.min(1.0, Math.abs(deviation) / 0.02);
        int baseQty = Math.max(2, (int) Math.round(maxQty * (0.3 + 0.7 * intensity)));
        int qty = ThreadLocalRandom.current().nextInt(Math.max(1, baseQty / 2), baseQty + 1);

        if (deviation < -triggerThreshold) {
            if (book.bestAsk() == null) {
                return;
            }
            BigDecimal buyPrice = BotPricingUtil.clampToPriceBand(
                    stock,
                    book.bestAsk().multiply(new BigDecimal("1.0015"))
            );
            orderService.createBotOrder(
                    bot.getUserId(),
                    new OrderRequest(
                            stock.getId(),
                            qty,
                            OrderSide.BUY,
                            OrderType.LIMIT,
                            TimeInForce.IOC,
                            buyPrice,
                            account.fundingCurrency()
                    ),
                    config.isIgnoreMarketHours()
            );
        } else if (deviation > triggerThreshold && account.availableShares() > 0) {
            if (book.bestBid() == null) {
                return;
            }
            int sellQty = Math.min(qty, account.availableShares());
            BigDecimal sellPrice = BotPricingUtil.clampToPriceBand(
                    stock,
                    book.bestBid().multiply(new BigDecimal("0.9985"))
            );
            orderService.createBotOrder(
                    bot.getUserId(),
                    new OrderRequest(
                            stock.getId(),
                            sellQty,
                            OrderSide.SELL,
                            OrderType.LIMIT,
                            TimeInForce.IOC,
                            sellPrice,
                            account.fundingCurrency()
                    ),
                    config.isIgnoreMarketHours()
            );
        }
    }
}