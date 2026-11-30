package com.siddharth.tradesim_backend.bot.service;

import com.siddharth.tradesim_backend.bot.enums.BotArchetype;
import com.siddharth.tradesim_backend.bot.model.BotProfile;
import com.siddharth.tradesim_backend.bot.model.dto.BotAccountSnapshot;
import com.siddharth.tradesim_backend.exchange.model.Exchange;
import com.siddharth.tradesim_backend.position.PositionRepository;
import com.siddharth.tradesim_backend.position.model.Position;
import com.siddharth.tradesim_backend.stock.model.Stock;
import com.siddharth.tradesim_backend.trading_account.TradingAccountRepository;
import com.siddharth.tradesim_backend.trading_account.model.TradingAccount;
import com.siddharth.tradesim_backend.wallet.enums.MultiCurrencyStatus;
import com.siddharth.tradesim_backend.wallet.model.Wallet;
import com.siddharth.tradesim_backend.wallet.model.WalletBucket;
import com.siddharth.tradesim_backend.wallet.repository.WalletBucketRepository;
import com.siddharth.tradesim_backend.wallet.repository.WalletRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

@Service
@RequiredArgsConstructor
public class BotInventoryService {
    private static final BigDecimal INR_LOW_THRESHOLD = new BigDecimal("500000.0000");
    private static final BigDecimal INR_TOPUP = new BigDecimal("10000000.0000");
    private static final BigDecimal OTHER_LOW_THRESHOLD = new BigDecimal("25000.0000");
    private static final BigDecimal OTHER_TOPUP = new BigDecimal("250000.0000");
    private static final int MM_MIN_SHARES = 500;
    private static final int MM_TOPUP_SHARES = 3000;

    private final TradingAccountRepository tradingAccountRepository;
    private final WalletRepository walletRepository;
    private final WalletBucketRepository walletBucketRepository;
    private final PositionRepository positionRepository;

    @Transactional
    public BotAccountSnapshot ensureBotLiquidity(BotProfile bot, Stock stock, Exchange exchange) {
        TradingAccount tradingAccount = tradingAccountRepository.findByUserId(bot.getUserId()).orElse(null);
        Wallet wallet = walletRepository.findByUserId(bot.getUserId()).orElse(null);

        if (tradingAccount == null || wallet == null) {
            return new BotAccountSnapshot(exchange.getCurrency(), 0, 0);
        }

        String fundingCurrency = wallet.getMultiCurrencyStatus() == MultiCurrencyStatus.APPROVED
                ? exchange.getCurrency()
                : tradingAccount.getBaseCurrency();

        WalletBucket bucket = walletBucketRepository.findByWalletIdAndCurrencyForUpdate(wallet.getId(), fundingCurrency)
                .orElseGet(() -> walletBucketRepository.save(WalletBucket.builder()
                        .wallet(wallet)
                        .currency(fundingCurrency)
                        .balance(BigDecimal.ZERO)
                        .lockedBalance(BigDecimal.ZERO)
                        .build()));

        boolean isInr = "INR".equalsIgnoreCase(fundingCurrency);
        BigDecimal threshold = isInr ? INR_LOW_THRESHOLD : OTHER_LOW_THRESHOLD;
        BigDecimal topup = isInr ? INR_TOPUP : OTHER_TOPUP;

        if (bucket.getAvailableBalance().compareTo(threshold) < 0) {
            bucket.setBalance(bucket.getBalance().add(topup));
            walletBucketRepository.save(bucket);
        }

        Position position = positionRepository.findUnlockedByUserIdAndStockId(bot.getUserId(), stock.getId()).orElse(null);

        if (bot.getArchetype() == BotArchetype.MARKET_MAKER) {
            if (position == null || position.getAvailableQuantity() < MM_MIN_SHARES) {
                Position target = position != null ? position : Position.builder()
                        .userId(bot.getUserId())
                        .stockId(stock.getId())
                        .realizedPnl(BigDecimal.ZERO)
                        .build();
                BigDecimal refPrice = stock.getLastTradedPrice() != null ? stock.getLastTradedPrice() : BigDecimal.TEN;
                target.addInvestment(refPrice.multiply(BigDecimal.valueOf(MM_TOPUP_SHARES)), MM_TOPUP_SHARES);
                position = positionRepository.save(target);
            }
        }

        int total = position != null ? position.getQuantity() : 0;
        int available = position != null ? position.getAvailableQuantity() : 0;

        return new BotAccountSnapshot(fundingCurrency, total, available);
    }
}