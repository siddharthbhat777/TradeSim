package com.siddharth.tradesim_backend.order.orderbook;

import com.siddharth.tradesim_backend.exchange.ExchangeRepository;
import com.siddharth.tradesim_backend.exchange.model.Exchange;
import com.siddharth.tradesim_backend.notification.NotificationService;
import com.siddharth.tradesim_backend.notification.enums.NotificationType;
import com.siddharth.tradesim_backend.order.enums.OrderSide;
import com.siddharth.tradesim_backend.order.enums.OrderStatus;
import com.siddharth.tradesim_backend.order.enums.OrderType;
import com.siddharth.tradesim_backend.order.enums.TimeInForce;
import com.siddharth.tradesim_backend.order.model.Fill;
import com.siddharth.tradesim_backend.order.model.Order;
import com.siddharth.tradesim_backend.order.repository.FillRepository;
import com.siddharth.tradesim_backend.order.repository.OrderRepository;
import com.siddharth.tradesim_backend.portfolio.model.dto.TradeExecution;
import com.siddharth.tradesim_backend.portfolio.service.PortfolioService;
import com.siddharth.tradesim_backend.stock.StockRepository;
import com.siddharth.tradesim_backend.stock.model.Stock;
import com.siddharth.tradesim_backend.stock.service.MarketStateService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class OrderMatchingEngine {
    private final OrderBookManager orderBookManager;
    private final OrderRepository orderRepository;
    private final FillRepository fillRepository;
    private final PortfolioService portfolioService;
    private final MarketStateService marketStateService;
    private final StockRepository stockRepository;
    private final ExchangeRepository exchangeRepository;
    private final NotificationService notificationService;

    @Transactional
    public MatchResult match(Order order) {
        return matchInternal(order, false);
    }

    @Transactional
    public MatchResult matchForLiquidation(Order order) {
        return matchInternal(order, true);
    }

    private MatchResult matchInternal(Order order, boolean suppressSellNotification) {
        return orderBookManager.withLock(order.getStockId(), orderBook -> {
            if (order.getOrderType() == OrderType.MARKET && order.getBookPrice() == null) {
                MatchResult result = switch (order.getSide()) {
                    case BUY -> matchBuy(order, orderBook, suppressSellNotification);
                    case SELL -> matchSell(order, orderBook, suppressSellNotification);
                };

                orderRepository.save(order);
                return result;
            }

            boolean priceBandHit = false;
            boolean executedSomething = false;
            BigDecimal lastExecutionPrice = null;

            List<OrderBookEntry> skipped = new ArrayList<>();
            while (!orderBook.getBuyOrders().isEmpty() && !orderBook.getSellOrders().isEmpty()) {
                OrderBookEntry buyEntry = orderBook.getBuyOrders().peek();
                OrderBookEntry sellEntry = orderBook.getSellOrders().peek();

                if (buyEntry.price().compareTo(sellEntry.price()) < 0) {
                    break;
                }

                Order buyOrder = orderBookManager.getOrderOrLoad(buyEntry.orderId());
                if (buyOrder == null) {
                    orderBook.getBuyOrders().poll();
                    continue;
                }

                Order sellOrder = orderBookManager.getOrderOrLoad(sellEntry.orderId());
                if (sellOrder == null) {
                    orderBook.getSellOrders().poll();
                    continue;
                }

                int executedQuantity = Math.min(buyOrder.getRemainingQuantity(), sellOrder.getRemainingQuantity());
                if (executedQuantity <= 0) {
                    break;
                }

                BigDecimal executionPrice = sellEntry.price();
                if (cannotExecute(order.getStockId(), executionPrice)) {
                    priceBandHit = true;
                    skipped.add(orderBook.getSellOrders().poll());
                    continue;
                }

                if (buyOrder.getUserId().equals(sellOrder.getUserId())) {
                    skipped.add(orderBook.getSellOrders().poll());
                    continue;
                }

                executedSomething = true;
                lastExecutionPrice = executionPrice;

                executeTrade(buyOrder, sellOrder, executedQuantity, executionPrice, suppressSellNotification);
                orderBookManager.syncOrderState(orderBook, buyOrder);
                orderBookManager.syncOrderState(orderBook, sellOrder);
            }

            skipped.forEach(orderBook::addOrder);
            orderRepository.save(order);
            return new MatchResult(priceBandHit, executedSomething, lastExecutionPrice);
        });
    }

    private MatchResult matchBuy(Order order, OrderBook orderBook, boolean suppressSellNotification) {
        boolean priceBandHit = false;
        boolean executedSomething = false;
        BigDecimal lastExecutionPrice = null;

        List<OrderBookEntry> skipped = new ArrayList<>();
        while (order.getRemainingQuantity() > 0 && !orderBook.getSellOrders().isEmpty()) {
            OrderBookEntry sellEntry = orderBook.getSellOrders().peek();
            Order sellOrder = orderBookManager.getOrderOrLoad(sellEntry.orderId());
            if (sellOrder == null) {
                orderBook.getSellOrders().poll();
                continue;
            }

            int executedQuantity = Math.min(order.getRemainingQuantity(), sellOrder.getRemainingQuantity());
            if (executedQuantity <= 0) {
                break;
            }

            BigDecimal executionPrice = sellEntry.price();
            if (cannotExecute(order.getStockId(), executionPrice)) {
                priceBandHit = true;
                skipped.add(orderBook.getSellOrders().poll());
                continue;
            }

            if (order.getUserId().equals(sellOrder.getUserId())) {
                skipped.add(orderBook.getSellOrders().poll());
                continue;
            }

            executedSomething = true;
            lastExecutionPrice = executionPrice;

            executeTrade(order, sellOrder, executedQuantity, executionPrice, suppressSellNotification);
            orderBookManager.syncOrderState(orderBook, order);
            orderBookManager.syncOrderState(orderBook, sellOrder);
        }

        skipped.forEach(orderBook::addOrder);
        return new MatchResult(priceBandHit, executedSomething, lastExecutionPrice);
    }

    private MatchResult matchSell(Order order, OrderBook orderBook, boolean suppressSellNotification) {
        boolean priceBandHit = false;
        boolean executedSomething = false;
        BigDecimal lastExecutionPrice = null;

        List<OrderBookEntry> skipped = new ArrayList<>();
        while (order.getRemainingQuantity() > 0 && !orderBook.getBuyOrders().isEmpty()) {
            OrderBookEntry buyEntry = orderBook.getBuyOrders().peek();
            Order buyOrder = orderBookManager.getOrderOrLoad(buyEntry.orderId());
            if (buyOrder == null) {
                orderBook.getBuyOrders().poll();
                continue;
            }

            int executedQuantity = Math.min(buyOrder.getRemainingQuantity(), order.getRemainingQuantity());
            if (executedQuantity <= 0) {
                break;
            }

            BigDecimal executionPrice = buyEntry.price();
            if (cannotExecute(order.getStockId(), executionPrice)) {
                priceBandHit = true;
                skipped.add(orderBook.getBuyOrders().poll());
                continue;
            }

            if (buyOrder.getUserId().equals(order.getUserId())) {
                skipped.add(orderBook.getBuyOrders().poll());
                continue;
            }

            executedSomething = true;
            lastExecutionPrice = executionPrice;

            executeTrade(buyOrder, order, executedQuantity, executionPrice, suppressSellNotification);
            orderBookManager.syncOrderState(orderBook, buyOrder);
            orderBookManager.syncOrderState(orderBook, order);
        }

        skipped.forEach(orderBook::addOrder);
        return new MatchResult(priceBandHit, executedSomething, lastExecutionPrice);
    }

    private void executeTrade(
            Order buyOrder,
            Order sellOrder,
            int executedQuantity,
            BigDecimal executionPrice,
            boolean suppressSellNotification
    ) {
        if (buyOrder.getSide() != OrderSide.BUY || sellOrder.getSide() != OrderSide.SELL) {
            throw new IllegalStateException("Invalid trade sides");
        }

        buyOrder.execute(executedQuantity);
        sellOrder.execute(executedQuantity);

        Fill fillOrder = Fill.builder()
                .buyOrderId(buyOrder.getId())
                .sellOrderId(sellOrder.getId())
                .stockId(buyOrder.getStockId())
                .quantity(executedQuantity)
                .price(executionPrice)
                .executedAt(Instant.now())
                .build();

        TradeExecution execution = new TradeExecution(
                buyOrder.getUserId(),
                sellOrder.getUserId(),
                buyOrder.getStockId(),
                executedQuantity,
                executionPrice,
                buyOrder.getId(),
                sellOrder.getId(),
                buyOrder.getOrderType(),
                sellOrder.getOrderType(),
                buyOrder.getReservationPrice(),
                buyOrder.getReservationPrice() != null,
                sellOrder.getOrderType() == OrderType.LIMIT || sellOrder.getTimeInForce() == TimeInForce.DAY || sellOrder.getTimeInForce() == TimeInForce.GTC,
                buyOrder.getFundingCurrency(),
                sellOrder.getFundingCurrency()
        );

        portfolioService.settleTrade(execution);
        marketStateService.recordTrade(buyOrder.getStockId(), executionPrice, executedQuantity);
        fillRepository.save(fillOrder);
        orderRepository.save(buyOrder);
        orderRepository.save(sellOrder);

        boolean notifyBuyer = buyOrder.getStatus() == OrderStatus.FILLED;
        boolean notifySeller = !suppressSellNotification && sellOrder.getStatus() == OrderStatus.FILLED;

        if (notifyBuyer || notifySeller) {
            Stock stock = stockRepository.findById(buyOrder.getStockId()).orElse(null);
            String symbol = stock != null ? stock.getSymbol() : "stock";
            String currency = stock != null
                    ? exchangeRepository.findById(stock.getExchangeId()).map(Exchange::getCurrency).orElse("")
                    : "";
            String formattedPrice = executionPrice.setScale(2, RoundingMode.HALF_UP).toPlainString()
                    + (currency.isEmpty() ? "" : " " + currency);

            if (notifyBuyer) {
                String priceSuffix = executedQuantity == buyOrder.getQuantity() ? " at " + formattedPrice : "";
                notificationService.notifyUser(
                        buyOrder.getUserId(),
                        "Your BUY order for " + buyOrder.getQuantity() + " share(s) of " + symbol + " has been completely filled" + priceSuffix + ".",
                        buyOrder.getId().toString(),
                        NotificationType.ORDER_FILLED,
                        "/app/order"
                );
            }

            if (notifySeller) {
                String priceSuffix = executedQuantity == sellOrder.getQuantity() ? " at " + formattedPrice : "";
                notificationService.notifyUser(
                        sellOrder.getUserId(),
                        "Your SELL order for " + sellOrder.getQuantity() + " share(s) of " + symbol + " has been completely filled" + priceSuffix + ".",
                        sellOrder.getId().toString(),
                        NotificationType.ORDER_FILLED,
                        "/app/order"
                );
            }
        }
    }

    private boolean cannotExecute(UUID stockId, BigDecimal executionPrice) {
        return !marketStateService.isWithinPriceBand(stockId, executionPrice);
    }
}