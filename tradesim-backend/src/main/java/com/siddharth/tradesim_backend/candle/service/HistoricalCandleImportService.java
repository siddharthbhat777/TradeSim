package com.siddharth.tradesim_backend.candle.service;

import com.siddharth.tradesim_backend.candle.enums.CandleInterval;
import com.siddharth.tradesim_backend.candle.model.StockCandle;
import com.siddharth.tradesim_backend.candle.repository.StockCandleRepository;
import com.siddharth.tradesim_backend.market_index.model.MarketIndex;
import com.siddharth.tradesim_backend.market_index.repository.MarketIndexRepository;
import com.siddharth.tradesim_backend.stock.StockRepository;
import com.siddharth.tradesim_backend.stock.model.Stock;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

@Slf4j
@Service
@RequiredArgsConstructor
public class HistoricalCandleImportService {
    private static final String CANDLES_PATTERN = "classpath*:data/candles/*.csv";

    private final StockRepository stockRepository;
    private final StockCandleRepository stockCandleRepository;
    private final MarketIndexRepository marketIndexRepository;
    private final CandleService candleService;

    @Value("${tradesim.candles.import-on-startup:true}")
    private boolean importOnStartup;

    @Order(20)
    @EventListener(ApplicationReadyEvent.class)
    public void importAllAvailableHistoricalCandles() {
        if (!importOnStartup) {
            return;
        }

        try {
            PathMatchingResourcePatternResolver resolver = new PathMatchingResourcePatternResolver();
            Resource[] resources = resolver.getResources(CANDLES_PATTERN);
            boolean importedAny = false;

            for (Resource resource : resources) {
                String filename = resource.getFilename();
                if (filename == null || !filename.toLowerCase().endsWith(".csv")) {
                    continue;
                }

                String symbol = filename.substring(0, filename.length() - 4).trim().toUpperCase();
                Stock stock = stockRepository.findBySymbolIgnoreCase(symbol).orElse(null);
                if (stock != null && importDailyCandlesFromResource(stock, resource) > 0) {
                    importedAny = true;
                }
            }

            if (importedAny) {
                for (MarketIndex index : marketIndexRepository.findAll()) {
                    candleService.backfillIndexDailyCandles(index);
                }
            }
        } catch (Exception e) {
            log.warn("Historical candle import skipped: {}", e.getMessage());
        }
    }

    public boolean hasHistoricalCsv(String symbol) {
        if (symbol == null || symbol.isBlank()) {
            return false;
        }
        PathMatchingResourcePatternResolver resolver = new PathMatchingResourcePatternResolver();
        Resource resource = resolver.getResource("classpath:data/candles/" + symbol.trim().toUpperCase() + ".csv");
        return resource.exists();
    }

    public Optional<BigDecimal> readLatestCloseForSymbol(String symbol) {
        if (symbol == null || symbol.isBlank()) {
            return Optional.empty();
        }

        PathMatchingResourcePatternResolver resolver = new PathMatchingResourcePatternResolver();
        Resource resource = resolver.getResource("classpath:data/candles/" + symbol.trim().toUpperCase() + ".csv");
        if (!resource.exists()) {
            return Optional.empty();
        }

        BigDecimal latestClose = null;
        Instant latestBucket = null;

        try (BufferedReader reader = new BufferedReader(new InputStreamReader(resource.getInputStream(), StandardCharsets.UTF_8))) {
            String line;
            boolean headerSkipped = false;

            while ((line = reader.readLine()) != null) {
                String trimmed = line.trim();
                if (trimmed.isEmpty()) {
                    continue;
                }
                if (!headerSkipped) {
                    headerSkipped = true;
                    if (trimmed.toLowerCase().startsWith("date,") || trimmed.toLowerCase().startsWith("time,")) {
                        continue;
                    }
                }

                String[] parts = trimmed.split(",");
                if (parts.length < 5) {
                    continue;
                }

                try {
                    Instant bucketStart = parseDate(parts[0].trim());
                    BigDecimal close = new BigDecimal(parts[4].trim()).setScale(4, RoundingMode.HALF_UP);
                    if (latestBucket == null || bucketStart.isAfter(latestBucket)) {
                        latestBucket = bucketStart;
                        latestClose = close;
                    }
                } catch (RuntimeException ignored) {
                }
            }
        } catch (Exception e) {
            log.warn("Failed to inspect historical CSV close for {}: {}", symbol, e.getMessage());
        }

        return Optional.ofNullable(latestClose);
    }

    @Transactional
    public int importDailyCandlesForStock(Stock stock) {
        try {
            PathMatchingResourcePatternResolver resolver = new PathMatchingResourcePatternResolver();
            Resource resource = resolver.getResource("classpath:data/candles/" + stock.getSymbol().toUpperCase() + ".csv");
            if (!resource.exists()) {
                return 0;
            }
            return importDailyCandlesFromResource(stock, resource);
        } catch (Exception e) {
            log.warn("Failed to import historical candles for {}: {}", stock.getSymbol(), e.getMessage());
            return 0;
        }
    }

    @Transactional
    public int importDailyCandlesFromResource(Stock stock, Resource resource) {
        if (stockCandleRepository.existsByStockIdAndInterval(stock.getId(), CandleInterval.ONE_DAY)) {
            return 0;
        }

        List<StockCandle> candles = new ArrayList<>();
        Set<Instant> seenBuckets = new HashSet<>();

        try (BufferedReader reader = new BufferedReader(new InputStreamReader(resource.getInputStream(), StandardCharsets.UTF_8))) {
            String line;
            boolean headerSkipped = false;

            while ((line = reader.readLine()) != null) {
                String trimmed = line.trim();
                if (trimmed.isEmpty()) {
                    continue;
                }
                if (!headerSkipped) {
                    headerSkipped = true;
                    if (trimmed.toLowerCase().startsWith("date,") || trimmed.toLowerCase().startsWith("time,")) {
                        continue;
                    }
                }

                String[] parts = trimmed.split(",");
                if (parts.length < 5) {
                    continue;
                }

                try {
                    Instant bucketStart = parseDate(parts[0].trim());
                    if (!seenBuckets.add(bucketStart)) {
                        continue;
                    }

                    BigDecimal open = new BigDecimal(parts[1].trim()).setScale(4, RoundingMode.HALF_UP);
                    BigDecimal high = new BigDecimal(parts[2].trim()).setScale(4, RoundingMode.HALF_UP);
                    BigDecimal low = new BigDecimal(parts[3].trim()).setScale(4, RoundingMode.HALF_UP);
                    BigDecimal close = new BigDecimal(parts[4].trim()).setScale(4, RoundingMode.HALF_UP);
                    long volume = parts.length >= 6 && !parts[5].trim().isEmpty()
                            ? new BigDecimal(parts[5].trim()).longValue()
                            : 0L;

                    candles.add(StockCandle.builder()
                            .stockId(stock.getId())
                            .interval(CandleInterval.ONE_DAY)
                            .bucketStart(bucketStart)
                            .open(open)
                            .high(high.max(open).max(close))
                            .low(low.min(open).min(close))
                            .close(close)
                            .volume(Math.max(0L, volume))
                            .build());
                } catch (RuntimeException ignored) {
                }
            }
        } catch (Exception e) {
            log.warn("Error reading historical CSV for {}: {}", stock.getSymbol(), e.getMessage());
            return 0;
        }

        if (!candles.isEmpty()) {
            stockCandleRepository.saveAll(candles);
            log.info("Imported {} daily historical candles for {}", candles.size(), stock.getSymbol());
        }

        return candles.size();
    }

    private Instant parseDate(String raw) {
        if (raw.contains("T")) {
            return Instant.parse(raw);
        }
        return LocalDate.parse(raw).atStartOfDay(ZoneOffset.UTC).toInstant();
    }
}