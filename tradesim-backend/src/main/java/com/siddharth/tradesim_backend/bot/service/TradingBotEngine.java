package com.siddharth.tradesim_backend.bot.service;

import com.siddharth.tradesim_backend.bot.enums.BotArchetype;
import com.siddharth.tradesim_backend.bot.model.BotProfile;
import com.siddharth.tradesim_backend.bot.model.BotSimulationConfig;
import com.siddharth.tradesim_backend.bot.model.dto.BotAccountSnapshot;
import com.siddharth.tradesim_backend.bot.model.dto.OrderBookSnapshot;
import com.siddharth.tradesim_backend.bot.repository.BotProfileRepository;
import com.siddharth.tradesim_backend.bot.repository.BotSimulationConfigRepository;
import com.siddharth.tradesim_backend.bot.strategy.TradingBotStrategy;
import com.siddharth.tradesim_backend.exchange.ExchangeRepository;
import com.siddharth.tradesim_backend.exchange.ExchangeService;
import com.siddharth.tradesim_backend.exchange.enums.ExchangeStatus;
import com.siddharth.tradesim_backend.exchange.model.Exchange;
import com.siddharth.tradesim_backend.order.orderbook.OrderBookEntry;
import com.siddharth.tradesim_backend.order.orderbook.OrderBookManager;
import com.siddharth.tradesim_backend.stock.StockRepository;
import com.siddharth.tradesim_backend.stock.enums.StockStatus;
import com.siddharth.tradesim_backend.stock.model.Stock;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.*;
import java.util.concurrent.ThreadLocalRandom;
import java.util.function.Function;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class TradingBotEngine {
    private static final int MAX_STOCKS_PER_TICK = 4;
    private static final List<BotArchetype> TRADING_ARCHETYPES = List.of(
            BotArchetype.MARKET_MAKER,
            BotArchetype.TREND_FOLLOWER,
            BotArchetype.MEAN_REVERTER,
            BotArchetype.RETAIL_NOISE
    );

    private final BotSimulationConfigRepository configRepository;
    private final BotProfileRepository botProfileRepository;
    private final StockRepository stockRepository;
    private final ExchangeRepository exchangeRepository;
    private final ExchangeService exchangeService;
    private final OrderBookManager orderBookManager;
    private final BotInventoryService botInventoryService;
    private final BotMarketMemory botMarketMemory;
    private final List<TradingBotStrategy> strategies;

    public BotSimulationConfig loadOrDefaultConfig() {
        return configRepository.findByConfigKey(BotSimulationConfig.DEFAULT_KEY)
                .orElseGet(() -> BotSimulationConfig.builder()
                        .configKey(BotSimulationConfig.DEFAULT_KEY)
                        .build());
    }

    public void runTick() {
        BotSimulationConfig config = loadOrDefaultConfig();
        if (!config.isTradingBotsEnabled()) {
            return;
        }

        List<Stock> activeStocks = stockRepository.findByStatus(StockStatus.ACTIVE);
        if (activeStocks.isEmpty()) {
            return;
        }

        Map<UUID, Exchange> exchangeMap = exchangeRepository.findAll().stream()
                .collect(Collectors.toMap(Exchange::getId, Function.identity()));

        Map<UUID, Boolean> openExchangeCache = new HashMap<>();
        List<Stock> tradableStocks = new ArrayList<>();

        for (Stock stock : activeStocks) {
            Exchange exchange = exchangeMap.get(stock.getExchangeId());
            if (exchange == null || exchange.getStatus() != ExchangeStatus.ACTIVE) {
                continue;
            }

            boolean allowed = config.isIgnoreMarketHours() || openExchangeCache.computeIfAbsent(
                    exchange.getId(),
                    id -> exchangeService.fetchMarketClock(id).marketOpenNow()
            );

            if (allowed) {
                tradableStocks.add(stock);
            }
        }

        if (tradableStocks.isEmpty()) {
            return;
        }

        List<BotProfile> activeBots = botProfileRepository.findByArchetypeInAndActiveTrue(TRADING_ARCHETYPES);
        if (activeBots.isEmpty()) {
            return;
        }

        Map<BotArchetype, List<BotProfile>> botsByArchetype = activeBots.stream()
                .collect(Collectors.groupingBy(BotProfile::getArchetype));

        Map<BotArchetype, TradingBotStrategy> strategyMap = strategies.stream()
                .collect(Collectors.toMap(TradingBotStrategy::supportedArchetype, Function.identity()));

        List<Stock> emptyBookStocks = new ArrayList<>();
        List<Stock> normalStocks = new ArrayList<>();

        for (Stock stock : tradableStocks) {
            botMarketMemory.recordPrice(stock.getId(), stock.getLastTradedPrice());
            OrderBookSnapshot snap = snapshotOrderBook(stock);
            if (snap.needsLiquidity()) {
                emptyBookStocks.add(stock);
            } else {
                normalStocks.add(stock);
            }
        }

        Collections.shuffle(normalStocks, ThreadLocalRandom.current());

        Set<UUID> selectedIds = new LinkedHashSet<>();
        List<Stock> stocksForTick = new ArrayList<>();
        for (Stock s : emptyBookStocks) {
            if (selectedIds.add(s.getId())) {
                stocksForTick.add(s);
            }
        }
        for (Stock s : normalStocks) {
            if (stocksForTick.size() >= MAX_STOCKS_PER_TICK && emptyBookStocks.isEmpty()) {
                break;
            }
            if (selectedIds.add(s.getId())) {
                stocksForTick.add(s);
                if (stocksForTick.size() >= Math.max(MAX_STOCKS_PER_TICK, emptyBookStocks.size() + 2)) {
                    break;
                }
            }
        }

        List<BotProfile> marketMakers = botsByArchetype.getOrDefault(BotArchetype.MARKET_MAKER, List.of());
        TradingBotStrategy mmStrategy = strategyMap.get(BotArchetype.MARKET_MAKER);

        for (Stock stock : stocksForTick) {
            Exchange exchange = exchangeMap.get(stock.getExchangeId());
            if (exchange == null) {
                continue;
            }

            if (mmStrategy != null && !marketMakers.isEmpty()) {
                for (BotProfile mm : marketMakers) {
                    executeSafely(mmStrategy, mm, stock, exchange, config);
                }
            }

            runRandomBotForArchetype(BotArchetype.TREND_FOLLOWER, botsByArchetype, strategyMap, stock, exchange, config);
            runRandomBotForArchetype(BotArchetype.MEAN_REVERTER, botsByArchetype, strategyMap, stock, exchange, config);
            runRandomBotForArchetype(BotArchetype.RETAIL_NOISE, botsByArchetype, strategyMap, stock, exchange, config);
        }
    }

    private void runRandomBotForArchetype(
            BotArchetype archetype,
            Map<BotArchetype, List<BotProfile>> botsByArchetype,
            Map<BotArchetype, TradingBotStrategy> strategyMap,
            Stock stock,
            Exchange exchange,
            BotSimulationConfig config
    ) {
        List<BotProfile> pool = botsByArchetype.get(archetype);
        TradingBotStrategy strategy = strategyMap.get(archetype);
        if (pool == null || pool.isEmpty() || strategy == null) {
            return;
        }
        BotProfile selected = pool.get(ThreadLocalRandom.current().nextInt(pool.size()));
        executeSafely(strategy, selected, stock, exchange, config);
    }

    private void executeSafely(
            TradingBotStrategy strategy,
            BotProfile bot,
            Stock stock,
            Exchange exchange,
            BotSimulationConfig config
    ) {
        try {
            Stock freshStock = stockRepository.findById(stock.getId()).orElse(stock);
            if (freshStock.getStatus() != StockStatus.ACTIVE) {
                return;
            }
            OrderBookSnapshot bookSnapshot = snapshotOrderBook(freshStock);
            BotAccountSnapshot accountSnapshot = botInventoryService.ensureBotLiquidity(bot, freshStock, exchange);
            strategy.execute(bot, freshStock, exchange, config, bookSnapshot, accountSnapshot);
        } catch (Exception e) {
            log.debug("Bot {} ({}) skipped on {}: {}", bot.getUserId(), bot.getArchetype(), stock.getSymbol(), e.getMessage());
        }
    }

    private OrderBookSnapshot snapshotOrderBook(Stock stock) {
        return orderBookManager.withLock(stock.getId(), orderBook -> {
            OrderBookEntry bestBid = orderBook.getBuyOrders().peek();
            OrderBookEntry bestAsk = orderBook.getSellOrders().peek();
            return new OrderBookSnapshot(
                    bestBid != null ? bestBid.price() : null,
                    bestAsk != null ? bestAsk.price() : null,
                    orderBook.getBuyOrders().size(),
                    orderBook.getSellOrders().size(),
                    stock.getLastTradedPrice() != null ? stock.getLastTradedPrice() : BigDecimal.TEN
            );
        });
    }
}