package com.siddharth.tradesim_backend.candle.service;

import com.siddharth.tradesim_backend.candle.enums.CandleInterval;
import com.siddharth.tradesim_backend.candle.model.IndexCandle;
import com.siddharth.tradesim_backend.candle.model.StockCandle;
import com.siddharth.tradesim_backend.candle.model.dto.CandleResponse;
import com.siddharth.tradesim_backend.candle.model.dto.IndexTickEvent;
import com.siddharth.tradesim_backend.candle.model.dto.StockTickEvent;
import com.siddharth.tradesim_backend.candle.repository.IndexCandleRepository;
import com.siddharth.tradesim_backend.candle.repository.StockCandleRepository;
import com.siddharth.tradesim_backend.exchange.ExchangeService;
import com.siddharth.tradesim_backend.market_index.MarketIndexException;
import com.siddharth.tradesim_backend.market_index.model.MarketIndex;
import com.siddharth.tradesim_backend.market_index.model.MarketIndexConstituent;
import com.siddharth.tradesim_backend.market_index.repository.MarketIndexConstituentRepository;
import com.siddharth.tradesim_backend.market_index.repository.MarketIndexRepository;
import com.siddharth.tradesim_backend.stock.StockException;
import com.siddharth.tradesim_backend.stock.StockRepository;
import com.siddharth.tradesim_backend.stock.model.Stock;
import lombok.RequiredArgsConstructor;
import org.jspecify.annotations.NonNull;
import org.springframework.data.domain.PageRequest;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class CandleService {
    private static final int DEFAULT_LIMIT = 200;
    private static final int MAX_LIMIT = 2000;

    private final StockCandleRepository stockCandleRepository;
    private final IndexCandleRepository indexCandleRepository;
    private final StockRepository stockRepository;
    private final MarketIndexRepository marketIndexRepository;
    private final MarketIndexConstituentRepository constituentRepository;
    private final ExchangeService exchangeService;
    private final SimpMessagingTemplate messagingTemplate;
    private final Clock clock;

    private final Map<UUID, Object> indexLocks = new ConcurrentHashMap<>();

    @Transactional
    public void recordStockTrade(Stock stock, BigDecimal executionPrice, int quantity) {
        Instant now = clock.instant();
        LocalDate exchangeDate = exchangeService.currentExchangeDate(stock.getExchangeId());
        Map<CandleInterval, CandleResponse> updatedCandles = new EnumMap<>(CandleInterval.class);

        for (CandleInterval interval : CandleInterval.values()) {
            Instant bucketStart = interval.resolveBucketStart(now, exchangeDate);
            StockCandle candle = stockCandleRepository
                    .findByStockIdAndIntervalAndBucketStart(stock.getId(), interval, bucketStart)
                    .orElseGet(() -> StockCandle.builder()
                            .stockId(stock.getId())
                            .interval(interval)
                            .bucketStart(bucketStart)
                            .open(executionPrice)
                            .high(executionPrice)
                            .low(executionPrice)
                            .close(executionPrice)
                            .volume(0L)
                            .build());

            if (executionPrice.compareTo(candle.getHigh()) > 0) {
                candle.setHigh(executionPrice);
            }
            if (executionPrice.compareTo(candle.getLow()) < 0) {
                candle.setLow(executionPrice);
            }
            candle.setClose(executionPrice);
            candle.setVolume(candle.getVolume() + quantity);

            stockCandleRepository.save(candle);
            updatedCandles.put(interval, toResponse(candle));
        }

        StockTickEvent tick = getTick(stock, executionPrice, updatedCandles);

        runAfterCommit(() -> messagingTemplate.convertAndSend("/topic/market-ticks", tick));
    }

    private static @NonNull StockTickEvent getTick(Stock stock, BigDecimal executionPrice, Map<CandleInterval, CandleResponse> updatedCandles) {
        BigDecimal marketCap = BigDecimal.ZERO;
        if (stock.getTotalIssuedShares() != null) {
            marketCap = executionPrice.multiply(BigDecimal.valueOf(stock.getTotalIssuedShares()));
        }

        return new StockTickEvent(
                stock.getId(),
                stock.getSymbol(),
                stock.getExchangeId(),
                executionPrice,
                stock.getDayVolume() != null ? stock.getDayVolume() : 0L,
                marketCap,
                updatedCandles
        );
    }

    @Transactional
    public void recordIndexValue(MarketIndex index, BigDecimal currentValue) {
        if (currentValue == null) {
            return;
        }

        Object lock = indexLocks.computeIfAbsent(index.getId(), _ -> new Object());
        Map<CandleInterval, CandleResponse> updatedCandles = new EnumMap<>(CandleInterval.class);

        synchronized (lock) {
            Instant now = clock.instant();
            LocalDate exchangeDate = exchangeService.currentExchangeDate(index.getExchangeId());

            for (CandleInterval interval : CandleInterval.values()) {
                Instant bucketStart = interval.resolveBucketStart(now, exchangeDate);
                IndexCandle candle = indexCandleRepository
                        .findByIndexIdAndIntervalAndBucketStart(index.getId(), interval, bucketStart)
                        .orElseGet(() -> IndexCandle.builder()
                                .indexId(index.getId())
                                .interval(interval)
                                .bucketStart(bucketStart)
                                .open(currentValue)
                                .high(currentValue)
                                .low(currentValue)
                                .close(currentValue)
                                .build());

                if (currentValue.compareTo(candle.getHigh()) > 0) {
                    candle.setHigh(currentValue);
                }
                if (currentValue.compareTo(candle.getLow()) < 0) {
                    candle.setLow(currentValue);
                }
                candle.setClose(currentValue);

                indexCandleRepository.save(candle);
                updatedCandles.put(interval, toResponse(candle));
            }
        }

        IndexTickEvent tick = getTick(index, currentValue, updatedCandles);

        runAfterCommit(() -> messagingTemplate.convertAndSend("/topic/index-ticks", tick));
    }

    private static @NonNull IndexTickEvent getTick(MarketIndex index, BigDecimal currentValue, Map<CandleInterval, CandleResponse> updatedCandles) {
        BigDecimal change = BigDecimal.ZERO;
        BigDecimal changePercent = BigDecimal.ZERO;
        if (index.getPreviousClose() != null && index.getPreviousClose().compareTo(BigDecimal.ZERO) > 0) {
            change = currentValue.subtract(index.getPreviousClose()).setScale(4, RoundingMode.HALF_UP);
            changePercent = change.multiply(BigDecimal.valueOf(100)).divide(index.getPreviousClose(), 4, RoundingMode.HALF_UP);
        }

        return new IndexTickEvent(
                index.getId(),
                index.getSymbol(),
                index.getExchangeId(),
                currentValue,
                change,
                changePercent,
                index.getDayOpen(),
                index.getDayHigh(),
                index.getDayLow(),
                index.getPreviousClose(),
                updatedCandles
        );
    }

    @Transactional
    public void backfillIndexDailyCandles(MarketIndex index) {
        if (index.getBaseMarketCap() == null || index.getBaseMarketCap().compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }
        if (indexCandleRepository.existsByIndexIdAndInterval(index.getId(), CandleInterval.ONE_DAY)) {
            return;
        }

        List<MarketIndexConstituent> constituents = constituentRepository.findByIndexId(index.getId());
        if (constituents.isEmpty()) {
            return;
        }

        List<UUID> stockIds = constituents.stream().map(MarketIndexConstituent::getStockId).toList();
        Map<UUID, Stock> stockMap = stockRepository.findAllById(stockIds).stream()
                .filter(s -> s.getTradableFloatShares() != null && s.getTradableFloatShares() > 0)
                .collect(Collectors.toMap(Stock::getId, s -> s));

        if (stockMap.isEmpty()) {
            return;
        }

        List<StockCandle> allDailyCandles = stockCandleRepository
                .findByStockIdInAndIntervalOrderByBucketStartAsc(new ArrayList<>(stockMap.keySet()), CandleInterval.ONE_DAY);

        if (allDailyCandles.isEmpty()) {
            return;
        }

        TreeMap<Instant, Map<UUID, StockCandle>> groupedByDay = new TreeMap<>();
        for (StockCandle candle : allDailyCandles) {
            groupedByDay.computeIfAbsent(candle.getBucketStart(), _ -> new HashMap<>()).put(candle.getStockId(), candle);
        }

        Map<UUID, StockCandle> lastKnownCandles = new HashMap<>();
        List<IndexCandle> indexCandles = new ArrayList<>();

        for (Map.Entry<Instant, Map<UUID, StockCandle>> entry : groupedByDay.entrySet()) {
            lastKnownCandles.putAll(entry.getValue());

            BigDecimal openCap = BigDecimal.ZERO;
            BigDecimal highCap = BigDecimal.ZERO;
            BigDecimal lowCap = BigDecimal.ZERO;
            BigDecimal closeCap = BigDecimal.ZERO;

            for (Map.Entry<UUID, Stock> stockEntry : stockMap.entrySet()) {
                StockCandle c = lastKnownCandles.get(stockEntry.getKey());
                if (c == null) {
                    continue;
                }
                BigDecimal shares = BigDecimal.valueOf(stockEntry.getValue().getTradableFloatShares());
                openCap = openCap.add(c.getOpen().multiply(shares));
                highCap = highCap.add(c.getHigh().multiply(shares));
                lowCap = lowCap.add(c.getLow().multiply(shares));
                closeCap = closeCap.add(c.getClose().multiply(shares));
            }

            if (closeCap.compareTo(BigDecimal.ZERO) > 0) {
                BigDecimal openVal = toIndexValue(openCap, index);
                BigDecimal highVal = toIndexValue(highCap, index);
                BigDecimal lowVal = toIndexValue(lowCap, index);
                BigDecimal closeVal = toIndexValue(closeCap, index);

                BigDecimal normalizedHigh = highVal.max(openVal).max(closeVal);
                BigDecimal normalizedLow = lowVal.min(openVal).min(closeVal);

                indexCandles.add(IndexCandle.builder()
                        .indexId(index.getId())
                        .interval(CandleInterval.ONE_DAY)
                        .bucketStart(entry.getKey())
                        .open(openVal)
                        .high(normalizedHigh)
                        .low(normalizedLow)
                        .close(closeVal)
                        .build());
            }
        }

        if (!indexCandles.isEmpty()) {
            indexCandleRepository.saveAll(indexCandles);
        }
    }

    @Transactional(readOnly = true)
    public List<CandleResponse> fetchStockCandles(UUID stockId, CandleInterval interval, Integer limit) {
        if (!stockRepository.existsById(stockId)) {
            throw StockException.notFound("Stock not found");
        }

        CandleInterval resolvedInterval = interval != null ? interval : CandleInterval.ONE_DAY;
        int resolvedLimit = clampLimit(limit);

        List<StockCandle> candles = new ArrayList<>(
                stockCandleRepository.findByStockIdAndIntervalOrderByBucketStartDesc(
                        stockId,
                        resolvedInterval,
                        PageRequest.of(0, resolvedLimit)
                )
        );
        Collections.reverse(candles);

        return candles.stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public List<CandleResponse> fetchIndexCandles(UUID indexId, CandleInterval interval, Integer limit) {
        if (!marketIndexRepository.existsById(indexId)) {
            throw MarketIndexException.notFound("Index not found");
        }

        CandleInterval resolvedInterval = interval != null ? interval : CandleInterval.ONE_DAY;
        int resolvedLimit = clampLimit(limit);

        List<IndexCandle> candles = new ArrayList<>(
                indexCandleRepository.findByIndexIdAndIntervalOrderByBucketStartDesc(
                        indexId,
                        resolvedInterval,
                        PageRequest.of(0, resolvedLimit)
                )
        );
        Collections.reverse(candles);

        return candles.stream().map(this::toResponse).toList();
    }

    private BigDecimal toIndexValue(BigDecimal marketCap, MarketIndex index) {
        return marketCap
                .divide(index.getBaseMarketCap(), 8, RoundingMode.HALF_UP)
                .multiply(index.getBaseValue())
                .setScale(4, RoundingMode.HALF_UP);
    }

    private int clampLimit(Integer limit) {
        if (limit == null || limit <= 0) {
            return DEFAULT_LIMIT;
        }
        return Math.min(limit, MAX_LIMIT);
    }

    private CandleResponse toResponse(StockCandle candle) {
        return new CandleResponse(
                candle.getBucketStart(),
                candle.getOpen(),
                candle.getHigh(),
                candle.getLow(),
                candle.getClose(),
                candle.getVolume() != null ? candle.getVolume() : 0L
        );
    }

    private CandleResponse toResponse(IndexCandle candle) {
        return new CandleResponse(
                candle.getBucketStart(),
                candle.getOpen(),
                candle.getHigh(),
                candle.getLow(),
                candle.getClose(),
                0L
        );
    }

    private void runAfterCommit(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }
}