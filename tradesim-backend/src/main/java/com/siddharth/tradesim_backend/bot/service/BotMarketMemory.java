package com.siddharth.tradesim_backend.bot.service;

import com.siddharth.tradesim_backend.candle.enums.CandleInterval;
import com.siddharth.tradesim_backend.candle.model.StockCandle;
import com.siddharth.tradesim_backend.candle.repository.StockCandleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Deque;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
public class BotMarketMemory {
    private static final int MAX_WINDOW = 40;

    private final StockCandleRepository stockCandleRepository;
    private final Map<UUID, Deque<BigDecimal>> priceHistory = new ConcurrentHashMap<>();
    private final Map<UUID, BigDecimal> anchorPrices = new ConcurrentHashMap<>();

    public void recordPrice(UUID stockId, BigDecimal price) {
        if (stockId == null || price == null || price.compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }

        Deque<BigDecimal> window = getOrBootstrapWindow(stockId);
        anchorPrices.putIfAbsent(stockId, price);

        synchronized (window) {
            window.addLast(price);
            while (window.size() > MAX_WINDOW) {
                window.removeFirst();
            }
        }
    }

    public BigDecimal anchorPrice(UUID stockId, BigDecimal fallback) {
        if (stockId == null) {
            return fallback;
        }
        getOrBootstrapWindow(stockId);
        BigDecimal anchor = anchorPrices.get(stockId);
        return anchor != null && anchor.compareTo(BigDecimal.ZERO) > 0 ? anchor : fallback;
    }

    public BigDecimal movingAverage(UUID stockId, int periods, BigDecimal fallback) {
        List<BigDecimal> snapshot = snapshot(stockId);
        if (snapshot.isEmpty()) {
            return fallback;
        }

        int count = Math.min(periods, snapshot.size());
        BigDecimal sum = BigDecimal.ZERO;
        for (int i = snapshot.size() - count; i < snapshot.size(); i++) {
            sum = sum.add(snapshot.get(i));
        }

        return sum.divide(BigDecimal.valueOf(count), 4, RoundingMode.HALF_UP);
    }

    public double recentVolatilityFraction(UUID stockId) {
        List<BigDecimal> snapshot = snapshot(stockId);
        if (snapshot.size() < 3) {
            return 0.004;
        }

        int start = Math.max(0, snapshot.size() - 20);
        int n = snapshot.size() - start;
        double sum = 0.0;
        for (int i = start; i < snapshot.size(); i++) {
            sum += snapshot.get(i).doubleValue();
        }
        double mean = sum / n;
        if (mean <= 0.0) {
            return 0.004;
        }

        double varianceSum = 0.0;
        for (int i = start; i < snapshot.size(); i++) {
            double diff = snapshot.get(i).doubleValue() - mean;
            varianceSum += diff * diff;
        }
        double stdDev = Math.sqrt(varianceSum / n);
        return Math.max(0.002, Math.min(0.05, stdDev / mean));
    }

    private Deque<BigDecimal> getOrBootstrapWindow(UUID stockId) {
        return priceHistory.computeIfAbsent(stockId, id -> {
            Deque<BigDecimal> deque = new ArrayDeque<>(MAX_WINDOW);
            List<StockCandle> recent = new ArrayList<>(
                    stockCandleRepository.findByStockIdAndIntervalOrderByBucketStartDesc(
                            id,
                            CandleInterval.ONE_DAY,
                            PageRequest.of(0, 25)
                    )
            );
            Collections.reverse(recent);

            List<BigDecimal> validCloses = new ArrayList<>();
            for (StockCandle candle : recent) {
                if (candle.getClose() != null && candle.getClose().compareTo(BigDecimal.ZERO) > 0) {
                    deque.addLast(candle.getClose());
                    validCloses.add(candle.getClose());
                }
            }

            if (!validCloses.isEmpty()) {
                anchorPrices.putIfAbsent(id, computeMedian(validCloses));
            }
            return deque;
        });
    }

    private BigDecimal computeMedian(List<BigDecimal> values) {
        List<BigDecimal> sorted = new ArrayList<>(values);
        Collections.sort(sorted);
        int size = sorted.size();
        if (size % 2 == 1) {
            return sorted.get(size / 2);
        }
        return sorted.get((size / 2) - 1)
                .add(sorted.get(size / 2))
                .divide(BigDecimal.valueOf(2), 4, RoundingMode.HALF_UP);
    }

    private List<BigDecimal> snapshot(UUID stockId) {
        Deque<BigDecimal> window = priceHistory.get(stockId);
        if (window == null) {
            return List.of();
        }
        synchronized (window) {
            return new ArrayList<>(window);
        }
    }
}