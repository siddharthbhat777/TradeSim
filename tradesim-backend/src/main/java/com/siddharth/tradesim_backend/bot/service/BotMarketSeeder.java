package com.siddharth.tradesim_backend.bot.service;

import com.siddharth.tradesim_backend.auth.enums.AccountStatus;
import com.siddharth.tradesim_backend.auth.enums.Role;
import com.siddharth.tradesim_backend.auth.enums.ThemePreference;
import com.siddharth.tradesim_backend.auth.model.User;
import com.siddharth.tradesim_backend.auth.repository.AuthRepository;
import com.siddharth.tradesim_backend.bot.enums.BotArchetype;
import com.siddharth.tradesim_backend.bot.model.BotProfile;
import com.siddharth.tradesim_backend.bot.model.BotSimulationConfig;
import com.siddharth.tradesim_backend.bot.model.dto.CatalogCompanyTemplate;
import com.siddharth.tradesim_backend.bot.model.dto.GeneratedBotPerson;
import com.siddharth.tradesim_backend.bot.repository.BotProfileRepository;
import com.siddharth.tradesim_backend.bot.repository.BotSimulationConfigRepository;
import com.siddharth.tradesim_backend.candle.service.CandleService;
import com.siddharth.tradesim_backend.candle.service.HistoricalCandleImportService;
import com.siddharth.tradesim_backend.company.enums.CompanyRepresentativeAssignmentRole;
import com.siddharth.tradesim_backend.company.enums.CompanyRepresentativeAssignmentStatus;
import com.siddharth.tradesim_backend.company.enums.CompanyStatus;
import com.siddharth.tradesim_backend.company.model.Company;
import com.siddharth.tradesim_backend.company.model.CompanyRepresentativeAssignment;
import com.siddharth.tradesim_backend.company.repository.CompanyRepository;
import com.siddharth.tradesim_backend.company.repository.CompanyRepresentativeAssignmentRepository;
import com.siddharth.tradesim_backend.exchange.ExchangeRepository;
import com.siddharth.tradesim_backend.exchange.enums.ExchangeStatus;
import com.siddharth.tradesim_backend.exchange.model.Exchange;
import com.siddharth.tradesim_backend.market_index.MarketIndexService;
import com.siddharth.tradesim_backend.market_index.model.MarketIndex;
import com.siddharth.tradesim_backend.market_index.model.MarketIndexConstituent;
import com.siddharth.tradesim_backend.market_index.repository.MarketIndexConstituentRepository;
import com.siddharth.tradesim_backend.market_index.repository.MarketIndexRepository;
import com.siddharth.tradesim_backend.position.PositionRepository;
import com.siddharth.tradesim_backend.position.model.Position;
import com.siddharth.tradesim_backend.stock.StockRepository;
import com.siddharth.tradesim_backend.stock.enums.Sector;
import com.siddharth.tradesim_backend.stock.enums.StockStatus;
import com.siddharth.tradesim_backend.stock.model.Stock;
import com.siddharth.tradesim_backend.trading_account.TradingAccountRepository;
import com.siddharth.tradesim_backend.trading_account.model.TradingAccount;
import com.siddharth.tradesim_backend.wallet.enums.MultiCurrencyStatus;
import com.siddharth.tradesim_backend.wallet.model.Wallet;
import com.siddharth.tradesim_backend.wallet.model.WalletBucket;
import com.siddharth.tradesim_backend.wallet.repository.WalletBucketRepository;
import com.siddharth.tradesim_backend.wallet.repository.WalletRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class BotMarketSeeder {
    private static final int TARGET_MARKET_MAKERS = 3;
    private static final int TARGET_TREND_FOLLOWERS = 3;
    private static final int TARGET_MEAN_REVERTERS = 3;
    private static final int TARGET_RETAIL_NOISE = 3;
    private static final int TARGET_BOT_COMPANIES_PER_EXCHANGE = 3;

    private record FlagshipStockSpec(
            String symbol,
            String companyName,
            String countryCode,
            String exchangeCode,
            Sector sector,
            BigDecimal fallbackPrice,
            int totalShares,
            boolean optionalCsvOnly
    ) {
    }

    private static final List<FlagshipStockSpec> FLAGSHIP_SPECS = List.of(
            new FlagshipStockSpec("RELIANCE", "Reliance Industries Limited", "IN", "NSE", Sector.ENERGY, new BigDecimal("1300.0000"), 10000000, false),
            new FlagshipStockSpec("TCS", "Tata Consultancy Services Limited", "IN", "NSE", Sector.TECHNOLOGY, new BigDecimal("4100.0000"), 6000000, false),
            new FlagshipStockSpec("INFY", "Infosys Limited", "IN", "NSE", Sector.TECHNOLOGY, new BigDecimal("1850.0000"), 7000000, false),
            new FlagshipStockSpec("HDFCBANK", "HDFC Bank Limited", "IN", "NSE", Sector.FINANCE, new BigDecimal("1720.0000"), 9000000, false),
            new FlagshipStockSpec("TMPV", "Tata Motors Passenger Vehicles Ltd", "IN", "NSE", Sector.INDUSTRIALS, new BigDecimal("720.0000"), 6000000, true),
            new FlagshipStockSpec("ICICIBANK", "ICICI Bank Limited", "IN", "NSE", Sector.FINANCE, new BigDecimal("1280.0000"), 8000000, true),
            new FlagshipStockSpec("AAPL", "Apple Inc.", "US", "NASDAQ", Sector.TECHNOLOGY, new BigDecimal("225.0000"), 10000000, false),
            new FlagshipStockSpec("MSFT", "Microsoft Corporation", "US", "NASDAQ", Sector.TECHNOLOGY, new BigDecimal("420.0000"), 8000000, false),
            new FlagshipStockSpec("NVDA", "NVIDIA Corporation", "US", "NASDAQ", Sector.TECHNOLOGY, new BigDecimal("135.0000"), 12000000, false),
            new FlagshipStockSpec("TSLA", "Tesla Inc.", "US", "NASDAQ", Sector.INDUSTRIALS, new BigDecimal("250.0000"), 5000000, false),
            new FlagshipStockSpec("AMZN", "Amazon.com Inc.", "US", "NASDAQ", Sector.CONSUMER_GOODS, new BigDecimal("200.0000"), 9000000, false)
    );

    private final ExchangeRepository exchangeRepository;
    private final CompanyRepository companyRepository;
    private final CompanyRepresentativeAssignmentRepository assignmentRepository;
    private final StockRepository stockRepository;
    private final MarketIndexRepository marketIndexRepository;
    private final MarketIndexConstituentRepository constituentRepository;
    private final MarketIndexService marketIndexService;
    private final HistoricalCandleImportService historicalCandleImportService;
    private final CandleService candleService;
    private final AuthRepository authRepository;
    private final TradingAccountRepository tradingAccountRepository;
    private final WalletRepository walletRepository;
    private final WalletBucketRepository walletBucketRepository;
    private final PositionRepository positionRepository;
    private final BotProfileRepository botProfileRepository;
    private final BotSimulationConfigRepository configRepository;
    private final BotIdentityGenerator botIdentityGenerator;
    private final PasswordEncoder passwordEncoder;

    @Value("${tradesim.bot.seed-on-startup:true}")
    private boolean seedOnStartup;

    @Order(10)
    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void seedEcosystemOnStartup() {
        if (!seedOnStartup) {
            return;
        }

        ensureSimulationConfig();

        Exchange nse = ensureExchange("National Stock Exchange", "NSE", "IN", "Asia/Kolkata", "INR", LocalTime.of(9, 15), LocalTime.of(15, 30));
        Exchange nasdaq = ensureExchange("NASDAQ Stock Market", "NASDAQ", "US", "America/New_York", "USD", LocalTime.of(9, 30), LocalTime.of(16, 0));

        List<Stock> seededFlagships = new ArrayList<>();
        List<Stock> nseFlagships = new ArrayList<>();
        List<Stock> nasdaqFlagships = new ArrayList<>();

        for (FlagshipStockSpec spec : FLAGSHIP_SPECS) {
            if (spec.optionalCsvOnly() && !historicalCandleImportService.hasHistoricalCsv(spec.symbol())) {
                continue;
            }
            Exchange targetExchange = "NSE".equals(spec.exchangeCode()) ? nse : nasdaq;
            Stock stock = ensureFlagshipStock(spec, targetExchange);
            seededFlagships.add(stock);
            if ("NSE".equals(spec.exchangeCode())) {
                nseFlagships.add(stock);
            } else {
                nasdaqFlagships.add(stock);
            }
        }

        ensureBenchmarkIndex("NIFTY 50 Benchmark", "NIFTY50", nse, new BigDecimal("24000.0000"), nseFlagships);
        ensureBenchmarkIndex("NASDAQ 100 Tech", "NDX100", nasdaq, new BigDecimal("20000.0000"), nasdaqFlagships);

        seedTradingBots(seededFlagships);
        seedBotManagedCompanies();

        log.info("TradeSim bot ecosystem ready (flagship stocks: {}, total bots: {})", seededFlagships.size(), authRepository.countByBotTrue());
    }

    private void ensureSimulationConfig() {
        configRepository.findByConfigKey(BotSimulationConfig.DEFAULT_KEY)
                .orElseGet(() -> configRepository.save(BotSimulationConfig.builder()
                        .configKey(BotSimulationConfig.DEFAULT_KEY)
                        .build()));
    }

    private Exchange ensureExchange(String name, String code, String countryCode, String timezone, String currency, LocalTime openTime, LocalTime closeTime) {
        return exchangeRepository.findByCode(code).orElseGet(() -> exchangeRepository.save(Exchange.builder()
                .name(name)
                .code(code)
                .countryCode(countryCode)
                .timezone(timezone)
                .currency(currency)
                .marketOpenTime(openTime)
                .marketCloseTime(closeTime)
                .status(ExchangeStatus.ACTIVE)
                .build()));
    }

    private Stock ensureFlagshipStock(FlagshipStockSpec spec, Exchange exchange) {
        Stock existing = stockRepository.findBySymbolIgnoreCase(spec.symbol()).orElse(null);
        if (existing != null) {
            historicalCandleImportService.importDailyCandlesForStock(existing);
            return existing;
        }

        Company company = companyRepository.findByCode(spec.symbol()).orElseGet(() -> companyRepository.save(Company.builder()
                .name(spec.companyName())
                .code(spec.symbol())
                .country(spec.countryCode())
                .status(CompanyStatus.ACTIVE)
                .build()));

        BigDecimal initialPrice = historicalCandleImportService.readLatestCloseForSymbol(spec.symbol())
                .orElse(spec.fallbackPrice());

        Stock saved = stockRepository.save(Stock.builder()
                .symbol(spec.symbol())
                .companyName(company.getName())
                .companyId(company.getId())
                .exchangeId(exchange.getId())
                .lastTradedPrice(initialPrice)
                .totalVolume(0L)
                .dayVolume(0L)
                .sector(spec.sector())
                .status(StockStatus.ACTIVE)
                .priceBandPercent(new BigDecimal("20.0000"))
                .totalIssuedShares(spec.totalShares())
                .tradableFloatShares(spec.totalShares())
                .build());

        historicalCandleImportService.importDailyCandlesForStock(saved);
        return saved;
    }

    private void ensureBenchmarkIndex(String name, String symbol, Exchange exchange, BigDecimal baseValue, List<Stock> stocks) {
        if (stocks.isEmpty()) {
            return;
        }

        MarketIndex index = marketIndexRepository.findByExchangeId(exchange.getId()).stream()
                .filter(i -> i.getSymbol().equalsIgnoreCase(symbol))
                .findFirst()
                .orElseGet(() -> marketIndexRepository.save(MarketIndex.builder()
                        .name(name)
                        .symbol(symbol)
                        .exchangeId(exchange.getId())
                        .baseValue(baseValue)
                        .build()));

        for (Stock stock : stocks) {
            if (!constituentRepository.existsByIndexIdAndStockId(index.getId(), stock.getId())) {
                constituentRepository.save(MarketIndexConstituent.builder()
                        .indexId(index.getId())
                        .stockId(stock.getId())
                        .build());
            }
        }

        if (index.getBaseMarketCap() == null || index.getBaseMarketCap().compareTo(BigDecimal.ZERO) == 0) {
            marketIndexService.initializeIndex(index.getId());
        } else {
            candleService.backfillIndexDailyCandles(index);
        }
    }

    private void seedTradingBots(List<Stock> flagshipStocks) {
        String encodedBotPassword = passwordEncoder.encode("BotAgent#2026!" + UUID.randomUUID());

        ensureTradingBotArchetype(BotArchetype.MARKET_MAKER, TARGET_MARKET_MAKERS, encodedBotPassword, flagshipStocks);
        ensureTradingBotArchetype(BotArchetype.TREND_FOLLOWER, TARGET_TREND_FOLLOWERS, encodedBotPassword, flagshipStocks);
        ensureTradingBotArchetype(BotArchetype.MEAN_REVERTER, TARGET_MEAN_REVERTERS, encodedBotPassword, flagshipStocks);
        ensureTradingBotArchetype(BotArchetype.RETAIL_NOISE, TARGET_RETAIL_NOISE, encodedBotPassword, flagshipStocks);

        List<BotProfile> marketMakers = botProfileRepository.findByArchetypeAndActiveTrue(BotArchetype.MARKET_MAKER);
        for (BotProfile mm : marketMakers) {
            ensureMarketMakerInventory(mm.getUserId(), flagshipStocks);
        }
    }

    private void ensureTradingBotArchetype(BotArchetype archetype, int targetCount, String encodedPassword, List<Stock> flagshipStocks) {
        long existing = botProfileRepository.countByArchetype(archetype);
        for (long i = existing; i < targetCount; i++) {
            String countryCode = (i % 2 == 0) ? "IN" : "US";
            boolean leaveMultiCurrencyUnrequested = archetype == BotArchetype.RETAIL_NOISE && i == targetCount - 1;

            User botUser = createBotAccount(countryCode, Role.USER, encodedPassword, !leaveMultiCurrencyUnrequested);

            BigDecimal risk = switch (archetype) {
                case MARKET_MAKER -> new BigDecimal("0.40");
                case TREND_FOLLOWER -> new BigDecimal("0.75");
                case MEAN_REVERTER -> new BigDecimal("0.55");
                default -> new BigDecimal("0.35");
            };

            int maxQty = switch (archetype) {
                case MARKET_MAKER -> 120;
                case TREND_FOLLOWER -> 60;
                case MEAN_REVERTER -> 50;
                default -> 25;
            };

            BigDecimal spread = archetype == BotArchetype.MARKET_MAKER
                    ? new BigDecimal("0.250").add(BigDecimal.valueOf(i).multiply(new BigDecimal("0.100")))
                    : new BigDecimal("0.400");

            botProfileRepository.save(BotProfile.builder()
                    .userId(botUser.getId())
                    .archetype(archetype)
                    .preferredCurrency("IN".equals(countryCode) ? "INR" : "USD")
                    .riskAppetite(risk)
                    .maxSpreadPercent(spread)
                    .maxOrderQuantity(maxQty)
                    .active(true)
                    .build());

            if (archetype == BotArchetype.MARKET_MAKER) {
                ensureMarketMakerInventory(botUser.getId(), flagshipStocks);
            }
        }
    }

    private void seedBotManagedCompanies() {
        long existingCorporatePrimaries = botProfileRepository.countByArchetype(BotArchetype.CORPORATE_PRIMARY);
        int targetCompanies = TARGET_BOT_COMPANIES_PER_EXCHANGE * 2;
        if (existingCorporatePrimaries >= targetCompanies) {
            return;
        }

        UUID assignerId = authRepository.findByRole(Role.ADMIN).stream()
                .map(User::getId)
                .findFirst()
                .orElse(null);

        String encodedBotPassword = passwordEncoder.encode("BotCorp#2026!" + UUID.randomUUID());

        for (long i = existingCorporatePrimaries; i < targetCompanies; i++) {
            String countryCode = (i % 2 == 0) ? "IN" : "US";
            CatalogCompanyTemplate template = botIdentityGenerator.nextAvailableStartup(countryCode);

            Company company = companyRepository.save(Company.builder()
                    .name(template.name())
                    .code(template.code())
                    .country(template.country())
                    .status(CompanyStatus.ACTIVE)
                    .build());

            User primaryBot = createBotAccount(template.country(), Role.COMPANY_REPRESENTATIVE, encodedBotPassword, true);
            User managerBot = createBotAccount(template.country(), Role.COMPANY_REPRESENTATIVE, encodedBotPassword, true);

            UUID resolvedAssigner = assignerId != null ? assignerId : primaryBot.getId();

            assignmentRepository.save(CompanyRepresentativeAssignment.builder()
                    .companyId(company.getId())
                    .userId(primaryBot.getId())
                    .assignedByUserId(resolvedAssigner)
                    .assignmentRole(CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT)
                    .status(CompanyRepresentativeAssignmentStatus.ACTIVE)
                    .build());

            assignmentRepository.save(CompanyRepresentativeAssignment.builder()
                    .companyId(company.getId())
                    .userId(managerBot.getId())
                    .assignedByUserId(resolvedAssigner)
                    .assignmentRole(CompanyRepresentativeAssignmentRole.MANAGER)
                    .status(CompanyRepresentativeAssignmentStatus.ACTIVE)
                    .build());

            String preferredCurrency = "IN".equalsIgnoreCase(template.country()) ? "INR" : "USD";
            botProfileRepository.save(BotProfile.builder()
                    .userId(primaryBot.getId())
                    .archetype(BotArchetype.CORPORATE_PRIMARY)
                    .preferredCurrency(preferredCurrency)
                    .riskAppetite(new BigDecimal("0.45"))
                    .maxOrderQuantity(200)
                    .managedCompanyId(company.getId())
                    .active(true)
                    .build());

            botProfileRepository.save(BotProfile.builder()
                    .userId(managerBot.getId())
                    .archetype(BotArchetype.CORPORATE_MANAGER)
                    .preferredCurrency(preferredCurrency)
                    .riskAppetite(new BigDecimal("0.60"))
                    .maxOrderQuantity(100)
                    .managedCompanyId(company.getId())
                    .active(true)
                    .build());
        }
    }

    private User createBotAccount(String countryCode, Role role, String encodedPassword, boolean multiCurrencyApproved) {
        GeneratedBotPerson person = botIdentityGenerator.generatePerson(countryCode);

        User user = authRepository.save(User.builder()
                .fullName(person.fullName())
                .username(person.username())
                .email(person.email())
                .password(encodedPassword)
                .linkedBankName(person.linkedBankName())
                .role(role)
                .accountStatus(AccountStatus.ACTIVE)
                .themePreference(ThemePreference.SYSTEM)
                .countryCode(person.countryCode())
                .bankBalance(new BigDecimal("50000000.0000"))
                .bot(true)
                .build());

        tradingAccountRepository.save(TradingAccount.builder()
                .userId(user.getId())
                .baseCurrency(person.baseCurrency())
                .build());

        Wallet wallet = walletRepository.save(Wallet.builder()
                .userId(user.getId())
                .multiCurrencyStatus(multiCurrencyApproved ? MultiCurrencyStatus.APPROVED : MultiCurrencyStatus.UNREQUESTED)
                .build());

        walletBucketRepository.save(WalletBucket.builder()
                .wallet(wallet)
                .currency("INR")
                .balance(new BigDecimal("25000000.0000"))
                .lockedBalance(BigDecimal.ZERO)
                .build());

        if (multiCurrencyApproved || "USD".equals(person.baseCurrency())) {
            walletBucketRepository.save(WalletBucket.builder()
                    .wallet(wallet)
                    .currency("USD")
                    .balance(new BigDecimal("500000.0000"))
                    .lockedBalance(BigDecimal.ZERO)
                    .build());
        }

        return user;
    }

    private void ensureMarketMakerInventory(UUID botUserId, List<Stock> stocks) {
        for (Stock stock : stocks) {
            if (positionRepository.findUnlockedByUserIdAndStockId(botUserId, stock.getId()).isPresent()) {
                continue;
            }
            int seedShares = 5000;
            BigDecimal cost = stock.getLastTradedPrice().multiply(BigDecimal.valueOf(seedShares));
            Position position = Position.builder()
                    .userId(botUserId)
                    .stockId(stock.getId())
                    .realizedPnl(BigDecimal.ZERO)
                    .build();
            position.addInvestment(cost, seedShares);
            positionRepository.save(position);
        }
    }
}