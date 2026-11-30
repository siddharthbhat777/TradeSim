package com.siddharth.tradesim_backend.stock;

import com.siddharth.tradesim_backend.candle.enums.CandleInterval;
import com.siddharth.tradesim_backend.candle.model.dto.CandleResponse;
import com.siddharth.tradesim_backend.candle.service.CandleService;
import com.siddharth.tradesim_backend.stock.model.dto.ChangeStatusRequest;
import com.siddharth.tradesim_backend.stock.model.dto.CreateStockRequest;
import com.siddharth.tradesim_backend.stock.model.dto.StockResponse;
import com.siddharth.tradesim_backend.stock.service.StockService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("stocks")
@RequiredArgsConstructor
public class StockController {
    private final StockService stockService;
    private final CandleService candleService;

    @GetMapping
    public ResponseEntity<List<StockResponse>> getStocks() {
        return ResponseEntity.ok(stockService.fetchStocks());
    }

    @GetMapping("sectors")
    public ResponseEntity<List<String>> getSectors() {
        return ResponseEntity.ok(stockService.fetchSectors());
    }

    @GetMapping("{stockId}")
    public ResponseEntity<StockResponse> getStock(@PathVariable UUID stockId) {
        return ResponseEntity.ok(stockService.getStock(stockId));
    }

    @GetMapping("{stockId}/candles")
    public ResponseEntity<List<CandleResponse>> getStockCandles(
            @PathVariable UUID stockId,
            @RequestParam(defaultValue = "ONE_DAY") CandleInterval interval,
            @RequestParam(defaultValue = "200") Integer limit
    ) {
        return ResponseEntity.ok(candleService.fetchStockCandles(stockId, interval, limit));
    }

    @PostMapping("add")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<StockResponse> addStock(@Valid @RequestBody CreateStockRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(stockService.addStock(request));
    }

    @PutMapping("change/{stockId}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<StockResponse> changeStockStatus(@PathVariable UUID stockId, @Valid @RequestBody ChangeStatusRequest request) {
        return ResponseEntity.ok(stockService.changeStockStatus(stockId, request.status()));
    }
}