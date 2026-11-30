package com.siddharth.tradesim_backend.bot.service;

import com.siddharth.tradesim_backend.auth.enums.AccountStatus;
import com.siddharth.tradesim_backend.auth.enums.Role;
import com.siddharth.tradesim_backend.auth.model.User;
import com.siddharth.tradesim_backend.auth.repository.AuthRepository;
import com.siddharth.tradesim_backend.bot.enums.BotArchetype;
import com.siddharth.tradesim_backend.bot.model.BotProfile;
import com.siddharth.tradesim_backend.bot.model.BotSimulationConfig;
import com.siddharth.tradesim_backend.bot.model.dto.BotAccountSnapshot;
import com.siddharth.tradesim_backend.bot.model.dto.CatalogCompanyTemplate;
import com.siddharth.tradesim_backend.bot.model.dto.GovernanceDecision;
import com.siddharth.tradesim_backend.bot.repository.BotProfileRepository;
import com.siddharth.tradesim_backend.bot.repository.BotSimulationConfigRepository;
import com.siddharth.tradesim_backend.company.enums.CompanyRepresentativeAssignmentRole;
import com.siddharth.tradesim_backend.company.enums.CompanyRepresentativeAssignmentStatus;
import com.siddharth.tradesim_backend.company.enums.CompanyStatus;
import com.siddharth.tradesim_backend.company.model.Company;
import com.siddharth.tradesim_backend.company.model.CompanyRepresentativeAssignment;
import com.siddharth.tradesim_backend.company.repository.CompanyRepository;
import com.siddharth.tradesim_backend.company.repository.CompanyRepresentativeAssignmentRepository;
import com.siddharth.tradesim_backend.exchange.ExchangeRepository;
import com.siddharth.tradesim_backend.exchange.ExchangeService;
import com.siddharth.tradesim_backend.exchange.enums.ExchangeStatus;
import com.siddharth.tradesim_backend.exchange.model.Exchange;
import com.siddharth.tradesim_backend.ipo.IpoService;
import com.siddharth.tradesim_backend.ipo.enums.IpoOfferStatus;
import com.siddharth.tradesim_backend.ipo.model.IpoOffer;
import com.siddharth.tradesim_backend.ipo.model.dto.CreateIpoOfferRequest;
import com.siddharth.tradesim_backend.ipo.repository.IpoOfferRepository;
import com.siddharth.tradesim_backend.ipo.repository.IpoSubscriptionRepository;
import com.siddharth.tradesim_backend.listing.ListingRequestRepository;
import com.siddharth.tradesim_backend.listing.ListingService;
import com.siddharth.tradesim_backend.listing.enums.ListingStatus;
import com.siddharth.tradesim_backend.listing.model.ListingRequest;
import com.siddharth.tradesim_backend.listing.model.dto.CapTableEntryRequest;
import com.siddharth.tradesim_backend.listing.model.dto.CreateListingRequest;
import com.siddharth.tradesim_backend.order.enums.OrderSide;
import com.siddharth.tradesim_backend.order.enums.OrderStatus;
import com.siddharth.tradesim_backend.order.enums.OrderType;
import com.siddharth.tradesim_backend.order.enums.TimeInForce;
import com.siddharth.tradesim_backend.order.model.Order;
import com.siddharth.tradesim_backend.order.model.dto.OrderRequest;
import com.siddharth.tradesim_backend.order.repository.OrderRepository;
import com.siddharth.tradesim_backend.order.service.OrderService;
import com.siddharth.tradesim_backend.position.PositionRepository;
import com.siddharth.tradesim_backend.position.model.Position;
import com.siddharth.tradesim_backend.stock.StockRepository;
import com.siddharth.tradesim_backend.stock.enums.Sector;
import com.siddharth.tradesim_backend.stock.enums.StockStatus;
import com.siddharth.tradesim_backend.stock.model.Stock;
import com.siddharth.tradesim_backend.wallet.WalletService;
import com.siddharth.tradesim_backend.wallet.enums.MultiCurrencyStatus;
import com.siddharth.tradesim_backend.wallet.model.Wallet;
import com.siddharth.tradesim_backend.wallet.repository.WalletRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ThreadLocalRandom;

@Slf4j
@Service
@RequiredArgsConstructor
public class CorporateBotEngine {
    private static final Duration INTERNAL_REVIEW_DELAY = Duration.ofSeconds(15);
    private static final Duration REJECTION_COOLDOWN = Duration.ofMinutes(3);
    private static final Duration BOT_IPO_WINDOW = Duration.ofMinutes(10);
    private static final int MAX_PENDING_EXCHANGE_LISTINGS = 4;
    private static final List<OrderStatus> ACTIVE_ORDER_STATUSES = List.of(OrderStatus.OPEN, OrderStatus.PARTIALLY_FILLED);
    private static final List<BotArchetype> CORPORATE_ARCHETYPES = List.of(BotArchetype.CORPORATE_PRIMARY, BotArchetype.CORPORATE_MANAGER);
    private static final List<BotArchetype> TRADING_ARCHETYPES = List.of(
            BotArchetype.RETAIL_NOISE,
            BotArchetype.TREND_FOLLOWER,
            BotArchetype.MEAN_REVERTER,
            BotArchetype.MARKET_MAKER
    );

    private final BotSimulationConfigRepository configRepository;
    private final BotProfileRepository botProfileRepository;
    private final AuthRepository authRepository;
    private final CompanyRepository companyRepository;
    private final CompanyRepresentativeAssignmentRepository assignmentRepository;
    private final ExchangeRepository exchangeRepository;
    private final ExchangeService exchangeService;
    private final StockRepository stockRepository;
    private final ListingRequestRepository listingRequestRepository;
    private final ListingService listingService;
    private final IpoOfferRepository ipoOfferRepository;
    private final IpoSubscriptionRepository ipoSubscriptionRepository;
    private final IpoService ipoService;
    private final WalletRepository walletRepository;
    private final WalletService walletService;
    private final PositionRepository positionRepository;
    private final OrderRepository orderRepository;
    private final OrderService orderService;
    private final BotInventoryService botInventoryService;
    private final BotIdentityGenerator botIdentityGenerator;
    private final CorporateGovernanceEvaluator governanceEvaluator;
    private final Clock clock;

    public BotSimulationConfig loadOrDefaultConfig() {
        return configRepository.findByConfigKey(BotSimulationConfig.DEFAULT_KEY)
                .orElseGet(() -> BotSimulationConfig.builder()
                        .configKey(BotSimulationConfig.DEFAULT_KEY)
                        .build());
    }

    public void runCorporateCycle() {
        BotSimulationConfig config = loadOrDefaultConfig();
        if (!config.isCorporateBotsEnabled()) {
            return;
        }

        processPendingInternalReviews();
        processManagerListingDrafts();
        processBotIpoLaunches();
        processBotIpoSubscriptions();
        processBotWalletUpgradeRequests();
        processInsiderFloatSelling(config);
    }

    public void processPendingInternalReviews() {
        List<ListingRequest> pendingReviews = listingRequestRepository
                .findWithCapTableByStatusOrderByCreatedAtAsc(ListingStatus.PENDING_INTERNAL_REVIEW);

        Instant now = clock.instant();

        for (ListingRequest request : pendingReviews) {
            try {
                if (request.getCreatedAt() != null && now.isBefore(request.getCreatedAt().plus(INTERNAL_REVIEW_DELAY))) {
                    continue;
                }

                CompanyRepresentativeAssignment primaryAssignment = assignmentRepository
                        .findByCompanyIdAndStatusAndAssignmentRole(
                                request.getCompanyId(),
                                CompanyRepresentativeAssignmentStatus.ACTIVE,
                                CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT
                        )
                        .orElse(null);

                if (primaryAssignment == null) {
                    continue;
                }

                User primaryUser = authRepository.findById(primaryAssignment.getUserId()).orElse(null);
                if (primaryUser == null || !primaryUser.isBot() || primaryUser.getAccountStatus() != AccountStatus.ACTIVE) {
                    continue;
                }

                Exchange exchange = exchangeRepository.findById(request.getExchangeId()).orElse(null);
                int activeReps = assignmentRepository
                        .findByCompanyIdAndStatus(request.getCompanyId(), CompanyRepresentativeAssignmentStatus.ACTIVE)
                        .size();

                GovernanceDecision decision = governanceEvaluator.evaluateListingDraft(request, exchange, activeReps);

                if (decision.approved()) {
                    listingService.approveInternalListingRequest(request.getId(), primaryUser.getId());
                    log.info("Bot Primary Contact {} approved internal listing draft for {}", primaryUser.getUsername(), request.getSymbol());
                } else {
                    listingService.rejectInternalListingRequest(request.getId(), decision.rejectionReason(), primaryUser.getId());
                    log.info("Bot Primary Contact {} rejected internal listing draft for {}: {}", primaryUser.getUsername(), request.getSymbol(), decision.rejectionReason());
                }
            } catch (Exception e) {
                log.debug("Skipped internal review for listing {}: {}", request.getId(), e.getMessage());
            }
        }
    }

    public void processManagerListingDrafts() {
        int currentPendingExchange = listingRequestRepository
                .findByStatusOrderByCreatedAtAsc(ListingStatus.PENDING_EXCHANGE_APPROVAL)
                .size();
        if (currentPendingExchange >= MAX_PENDING_EXCHANGE_LISTINGS) {
            return;
        }

        List<BotProfile> managerBots = new ArrayList<>(botProfileRepository.findByArchetypeAndActiveTrue(BotArchetype.CORPORATE_MANAGER));
        if (managerBots.isEmpty()) {
            return;
        }
        Collections.shuffle(managerBots, ThreadLocalRandom.current());

        Instant now = clock.instant();

        for (BotProfile managerBot : managerBots) {
            UUID companyId = managerBot.getManagedCompanyId();
            if (companyId == null) {
                continue;
            }

            try {
                boolean isStillActiveRep = assignmentRepository.existsByCompanyIdAndUserIdAndStatus(
                        companyId,
                        managerBot.getUserId(),
                        CompanyRepresentativeAssignmentStatus.ACTIVE
                );
                if (!isStillActiveRep) {
                    continue;
                }

                Company company = companyRepository.findById(companyId).orElse(null);
                if (company == null || company.getStatus() != CompanyStatus.ACTIVE) {
                    continue;
                }

                if (!stockRepository.findByCompanyId(companyId).isEmpty()) {
                    continue;
                }

                List<ListingRequest> companyListings = listingRequestRepository.findByCompanyIdOrderByCreatedAtDesc(companyId);
                boolean hasPending = companyListings.stream().anyMatch(r ->
                        r.getStatus() == ListingStatus.PENDING_INTERNAL_REVIEW
                                || r.getStatus() == ListingStatus.PENDING_EXCHANGE_APPROVAL
                );
                if (hasPending) {
                    continue;
                }

                boolean recentlyRejected = companyListings.stream()
                        .filter(r -> r.getStatus() == ListingStatus.REJECTED && r.getUpdatedAt() != null)
                        .anyMatch(r -> now.isBefore(r.getUpdatedAt().plus(REJECTION_COOLDOWN)));
                if (recentlyRejected) {
                    continue;
                }

                Exchange targetExchange = resolveExchangeForCompany(company);
                if (targetExchange == null || targetExchange.getStatus() != ExchangeStatus.ACTIVE) {
                    continue;
                }

                CreateListingRequest draft = buildListingDraft(company, targetExchange);
                if (draft == null) {
                    continue;
                }

                listingService.submitListingRequest(companyId, managerBot.getUserId(), draft);
                log.info("Bot Manager drafted listing for {} ({}) on {}", company.getName(), draft.symbol(), targetExchange.getCode());
                return;
            } catch (Exception e) {
                log.debug("Bot Manager draft skipped for company {}: {}", companyId, e.getMessage());
            }
        }
    }

    public void processBotIpoLaunches() {
        List<Stock> haltedStocks = stockRepository.findByStatus(StockStatus.HALTED);
        if (haltedStocks.isEmpty()) {
            return;
        }

        Instant now = clock.instant();

        for (Stock stock : haltedStocks) {
            try {
                if (ipoOfferRepository.existsByStockIdAndStatusIn(
                        stock.getId(),
                        List.of(IpoOfferStatus.PENDING_APPROVAL, IpoOfferStatus.SUBSCRIPTION_OPEN, IpoOfferStatus.ALLOTTED)
                )) {
                    continue;
                }

                CompanyRepresentativeAssignment primaryAssignment = assignmentRepository
                        .findByCompanyIdAndStatusAndAssignmentRole(
                                stock.getCompanyId(),
                                CompanyRepresentativeAssignmentStatus.ACTIVE,
                                CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT
                        )
                        .orElse(null);

                if (primaryAssignment == null) {
                    continue;
                }

                User primaryUser = authRepository.findById(primaryAssignment.getUserId()).orElse(null);
                if (primaryUser == null || !primaryUser.isBot() || primaryUser.getAccountStatus() != AccountStatus.ACTIVE) {
                    continue;
                }

                boolean recentlyRejected = ipoOfferRepository.findByCompanyIdOrderByCreatedAtDesc(stock.getCompanyId()).stream()
                        .filter(o -> o.getStockId().equals(stock.getId()) && o.getStatus() == IpoOfferStatus.REJECTED && o.getUpdatedAt() != null)
                        .anyMatch(o -> now.isBefore(o.getUpdatedAt().plus(REJECTION_COOLDOWN)));
                if (recentlyRejected) {
                    continue;
                }

                Exchange exchange = exchangeRepository.findById(stock.getExchangeId()).orElse(null);
                if (exchange == null || exchange.getStatus() != ExchangeStatus.ACTIVE) {
                    continue;
                }

                BigDecimal issuePrice = stock.getLastTradedPrice() != null && stock.getLastTradedPrice().compareTo(BigDecimal.ZERO) > 0
                        ? stock.getLastTradedPrice().setScale(2, RoundingMode.HALF_UP)
                        : ("INR".equalsIgnoreCase(exchange.getCurrency()) ? new BigDecimal("250.00") : new BigDecimal("50.00"));

                BigDecimal targetLotCost = "INR".equalsIgnoreCase(exchange.getCurrency())
                        ? new BigDecimal("15000")
                        : new BigDecimal("600");

                int sharesPerAllottee = targetLotCost.divide(issuePrice, 0, RoundingMode.HALF_UP).intValue();
                sharesPerAllottee = Math.max(5, Math.min(250, sharesPerAllottee));

                int maxAllottees = ThreadLocalRandom.current().nextInt(3, 6);

                CreateIpoOfferRequest offerRequest = new CreateIpoOfferRequest(
                        issuePrice,
                        sharesPerAllottee,
                        maxAllottees,
                        now,
                        now.plus(BOT_IPO_WINDOW)
                );

                ipoService.submitIpoOffer(stock.getCompanyId(), stock.getId(), primaryUser.getId(), offerRequest);
                log.info("Bot Primary Contact {} submitted IPO offer for {} ({} allottees x {} shares @ {})",
                        primaryUser.getUsername(), stock.getSymbol(), maxAllottees, sharesPerAllottee, issuePrice);
                return;
            } catch (Exception e) {
                log.debug("Bot IPO launch skipped for {}: {}", stock.getSymbol(), e.getMessage());
            }
        }
    }

    public void processBotIpoSubscriptions() {
        Instant now = clock.instant();
        List<IpoOffer> openOffers = ipoOfferRepository.findByStatusOrderByCreatedAtAsc(IpoOfferStatus.SUBSCRIPTION_OPEN).stream()
                .filter(offer -> !now.isBefore(offer.getSubscriptionStartAt()) && now.isBefore(offer.getSubscriptionEndAt()))
                .toList();

        if (openOffers.isEmpty()) {
            return;
        }

        List<BotProfile> tradingBots = new ArrayList<>(botProfileRepository.findByArchetypeInAndActiveTrue(TRADING_ARCHETYPES));
        if (tradingBots.isEmpty()) {
            return;
        }

        for (IpoOffer offer : openOffers) {
            int currentCount = ipoSubscriptionRepository.findByIpoOfferIdOrderByCreatedAtAsc(offer.getId()).size();
            int targetSubscribers = Math.min(tradingBots.size(), offer.getMaxAllottees() + 3);
            if (currentCount >= targetSubscribers) {
                continue;
            }

            Collections.shuffle(tradingBots, ThreadLocalRandom.current());
            int subscribedThisCycle = 0;

            for (BotProfile bot : tradingBots) {
                if (subscribedThisCycle >= 2 || currentCount + subscribedThisCycle >= targetSubscribers) {
                    break;
                }

                try {
                    User user = authRepository.findById(bot.getUserId()).orElse(null);
                    if (user == null || user.getRole() != Role.USER || user.getAccountStatus() != AccountStatus.ACTIVE) {
                        continue;
                    }

                    if (ipoSubscriptionRepository.existsByIpoOfferIdAndUserId(offer.getId(), bot.getUserId())) {
                        continue;
                    }

                    ipoService.subscribeToIpo(offer.getId(), bot.getUserId());
                    subscribedThisCycle++;
                    log.info("Bot trader {} subscribed to IPO {}", user.getUsername(), offer.getId());
                } catch (Exception e) {
                    log.debug("Bot {} skipped IPO subscription {}: {}", bot.getUserId(), offer.getId(), e.getMessage());
                }
            }
        }
    }

    public void processBotWalletUpgradeRequests() {
        if (ThreadLocalRandom.current().nextDouble() > 0.25) {
            return;
        }

        List<BotProfile> retailBots = botProfileRepository.findByArchetypeAndActiveTrue(BotArchetype.RETAIL_NOISE);
        for (BotProfile bot : retailBots) {
            try {
                Wallet wallet = walletRepository.findByUserId(bot.getUserId()).orElse(null);
                if (wallet != null && wallet.getMultiCurrencyStatus() == MultiCurrencyStatus.UNREQUESTED) {
                    walletService.requestMultiCurrencyAccess(bot.getUserId());
                    log.info("Bot trader {} submitted multi-currency wallet upgrade request", bot.getUserId());
                    return;
                }
            } catch (Exception e) {
                log.debug("Bot wallet request skipped for {}: {}", bot.getUserId(), e.getMessage());
            }
        }
    }

    public void processInsiderFloatSelling(BotSimulationConfig config) {
        List<BotProfile> corporateBots = botProfileRepository.findByArchetypeInAndActiveTrue(CORPORATE_ARCHETYPES);
        if (corporateBots.isEmpty()) {
            return;
        }

        for (BotProfile bot : corporateBots) {
            List<Position> positions = positionRepository.findByUserId(bot.getUserId());
            for (Position position : positions) {
                if (position.getAvailableQuantity() < 50) {
                    continue;
                }

                try {
                    Stock stock = stockRepository.findById(position.getStockId()).orElse(null);
                    if (stock == null || stock.getStatus() != StockStatus.ACTIVE) {
                        continue;
                    }

                    Exchange exchange = exchangeRepository.findById(stock.getExchangeId()).orElse(null);
                    if (exchange == null || exchange.getStatus() != ExchangeStatus.ACTIVE) {
                        continue;
                    }

                    if (!config.isIgnoreMarketHours() && !exchangeService.fetchMarketClock(exchange.getId()).marketOpenNow()) {
                        continue;
                    }

                    List<Order> openOrders = orderRepository.findByUserIdAndStockIdAndStatusIn(
                            bot.getUserId(),
                            stock.getId(),
                            ACTIVE_ORDER_STATUSES
                    );
                    if (!openOrders.isEmpty()) {
                        continue;
                    }

                    BotAccountSnapshot account = botInventoryService.ensureBotLiquidity(bot, stock, exchange);
                    int sellQty = Math.min(account.availableShares(), ThreadLocalRandom.current().nextInt(50, 251));
                    if (sellQty <= 0) {
                        continue;
                    }

                    BigDecimal ref = stock.getLastTradedPrice() != null ? stock.getLastTradedPrice() : BigDecimal.TEN;
                    double premium = ThreadLocalRandom.current().nextDouble(0.003, 0.012);
                    BigDecimal sellPrice = BotPricingUtil.clampToPriceBand(
                            stock,
                            ref.multiply(BigDecimal.valueOf(1.0 + premium))
                    );

                    orderService.createBotOrder(
                            bot.getUserId(),
                            new OrderRequest(
                                    stock.getId(),
                                    sellQty,
                                    OrderSide.SELL,
                                    OrderType.LIMIT,
                                    TimeInForce.GTC,
                                    sellPrice,
                                    account.fundingCurrency()
                            ),
                            config.isIgnoreMarketHours()
                    );
                    log.info("Corporate insider bot released {} shares of {} @ {}", sellQty, stock.getSymbol(), sellPrice);
                } catch (Exception e) {
                    log.debug("Insider float sell skipped for bot {}: {}", bot.getUserId(), e.getMessage());
                }
            }
        }
    }

    private Exchange resolveExchangeForCompany(Company company) {
        String preferredCode = "IN".equalsIgnoreCase(company.getCountry()) ? "NSE" : "NASDAQ";
        return exchangeRepository.findByCode(preferredCode)
                .or(() -> exchangeRepository.findAll().stream()
                        .filter(e -> e.getStatus() == ExchangeStatus.ACTIVE)
                        .findFirst())
                .orElse(null);
    }

    private CreateListingRequest buildListingDraft(Company company, Exchange exchange) {
        Optional<CatalogCompanyTemplate> templateOpt = botIdentityGenerator.loadCatalog().stream()
                .filter(t -> t.code().equalsIgnoreCase(company.getCode()))
                .findFirst();

        String symbol = botIdentityGenerator.deriveUniqueTicker(company.getName(), company.getCode());
        if (listingRequestRepository.existsBySymbolAndStatusIn(symbol, List.of(ListingStatus.PENDING_INTERNAL_REVIEW, ListingStatus.PENDING_EXCHANGE_APPROVAL))) {
            return null;
        }

        ThreadLocalRandom rng = ThreadLocalRandom.current();
        Sector sector = templateOpt.map(CatalogCompanyTemplate::sector)
                .orElseGet(() -> Sector.values()[rng.nextInt(Sector.values().length)]);

        boolean isInr = "INR".equalsIgnoreCase(exchange.getCurrency());
        BigDecimal minRef = templateOpt.map(CatalogCompanyTemplate::minReferencePrice)
                .orElse(isInr ? new BigDecimal("180") : new BigDecimal("30"));
        BigDecimal maxRef = templateOpt.map(CatalogCompanyTemplate::maxReferencePrice)
                .orElse(isInr ? new BigDecimal("950") : new BigDecimal("160"));

        double randomPrice = rng.nextDouble(minRef.doubleValue(), Math.max(minRef.doubleValue() + 1.0, maxRef.doubleValue()));
        BigDecimal referencePrice = BigDecimal.valueOf(randomPrice).setScale(2, RoundingMode.HALF_UP);
        int totalShares = templateOpt.map(CatalogCompanyTemplate::totalShares).orElse(1000000);

        List<CompanyRepresentativeAssignment> activeReps = assignmentRepository
                .findByCompanyIdAndStatus(company.getId(), CompanyRepresentativeAssignmentStatus.ACTIVE);

        double modeRoll = rng.nextDouble();
        Integer draftTotalShares;
        List<CapTableEntryRequest> capTable;

        if (modeRoll < 0.40 || activeReps.isEmpty()) {
            draftTotalShares = null;
            capTable = null;
        } else if (modeRoll < 0.75) {
            draftTotalShares = totalShares;
            int insiderPool = (int) Math.round(totalShares * 0.40);
            capTable = splitSharesAcrossReps(activeReps, insiderPool);
        } else {
            draftTotalShares = totalShares;
            capTable = splitSharesAcrossReps(activeReps, totalShares);
        }

        BigDecimal priceBand = new BigDecimal("15.00");
        if (rng.nextDouble() < 0.12 && activeReps.stream().allMatch(a -> authRepository.findById(a.getUserId()).map(User::isBot).orElse(false))) {
            priceBand = new BigDecimal("25.00");
        }

        return new CreateListingRequest(
                symbol,
                exchange.getId(),
                referencePrice,
                sector,
                priceBand,
                draftTotalShares,
                capTable
        );
    }

    private List<CapTableEntryRequest> splitSharesAcrossReps(List<CompanyRepresentativeAssignment> reps, int pool) {
        if (reps.size() == 1) {
            return List.of(new CapTableEntryRequest(reps.getFirst().getUserId(), pool));
        }

        List<CapTableEntryRequest> entries = new ArrayList<>();
        int remaining = pool;
        int primaryShare = (int) Math.round(pool * 0.55);

        CompanyRepresentativeAssignment primary = reps.stream()
                .filter(r -> r.getAssignmentRole() == CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT)
                .findFirst()
                .orElse(reps.getFirst());

        List<CompanyRepresentativeAssignment> others = reps.stream()
                .filter(r -> !r.getUserId().equals(primary.getUserId()))
                .toList();

        entries.add(new CapTableEntryRequest(primary.getUserId(), primaryShare));
        remaining -= primaryShare;

        int perOther = remaining / others.size();
        for (int i = 0; i < others.size(); i++) {
            int qty = (i == others.size() - 1) ? remaining : perOther;
            if (qty > 0) {
                entries.add(new CapTableEntryRequest(others.get(i).getUserId(), qty));
                remaining -= qty;
            }
        }

        return entries;
    }
}