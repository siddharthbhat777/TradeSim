package com.siddharth.tradesim_backend.ipo;

import com.siddharth.tradesim_backend.auth.enums.AccountStatus;
import com.siddharth.tradesim_backend.auth.enums.Role;
import com.siddharth.tradesim_backend.auth.model.User;
import com.siddharth.tradesim_backend.auth.repository.AuthRepository;
import com.siddharth.tradesim_backend.common.exceptions.BusinessException;
import com.siddharth.tradesim_backend.company.CompanyException;
import com.siddharth.tradesim_backend.company.enums.CompanyStatus;
import com.siddharth.tradesim_backend.company.model.Company;
import com.siddharth.tradesim_backend.company.repository.CompanyRepository;
import com.siddharth.tradesim_backend.company.service.CompanyRepresentativeAssignmentService;
import com.siddharth.tradesim_backend.exchange.ExchangeException;
import com.siddharth.tradesim_backend.exchange.ExchangeRepository;
import com.siddharth.tradesim_backend.exchange.ExchangeService;
import com.siddharth.tradesim_backend.exchange.model.Exchange;
import com.siddharth.tradesim_backend.forex.service.ForexService;
import com.siddharth.tradesim_backend.forex.service.FxFeeService;
import com.siddharth.tradesim_backend.ipo.enums.IpoOfferStatus;
import com.siddharth.tradesim_backend.ipo.enums.IpoSubscriptionStatus;
import com.siddharth.tradesim_backend.ipo.model.IpoOffer;
import com.siddharth.tradesim_backend.ipo.model.IpoSubscription;
import com.siddharth.tradesim_backend.ipo.model.dto.CreateIpoOfferRequest;
import com.siddharth.tradesim_backend.ipo.model.dto.IpoOfferResponse;
import com.siddharth.tradesim_backend.ipo.model.dto.IpoSubscriptionResponse;
import com.siddharth.tradesim_backend.ipo.repository.IpoOfferRepository;
import com.siddharth.tradesim_backend.ipo.repository.IpoSubscriptionRepository;
import com.siddharth.tradesim_backend.ledger.LedgerService;
import com.siddharth.tradesim_backend.notification.NotificationService;
import com.siddharth.tradesim_backend.notification.enums.NotificationType;
import com.siddharth.tradesim_backend.position.PositionRepository;
import com.siddharth.tradesim_backend.position.model.Position;
import com.siddharth.tradesim_backend.stock.StockRepository;
import com.siddharth.tradesim_backend.stock.enums.MarketCapCategory;
import com.siddharth.tradesim_backend.stock.enums.Sector;
import com.siddharth.tradesim_backend.stock.enums.StockStatus;
import com.siddharth.tradesim_backend.stock.model.Stock;
import com.siddharth.tradesim_backend.stock.model.dto.StockResponse;
import com.siddharth.tradesim_backend.stock.service.StockService;
import com.siddharth.tradesim_backend.trading_account.TradingAccountService;
import com.siddharth.tradesim_backend.trading_account.model.TradingAccount;
import com.siddharth.tradesim_backend.wallet.WalletService;
import com.siddharth.tradesim_backend.wallet.model.Wallet;
import com.siddharth.tradesim_backend.wallet.model.WalletBucket;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class IpoServiceTest {

    @Mock
    private IpoOfferRepository ipoOfferRepository;

    @Mock
    private IpoSubscriptionRepository ipoSubscriptionRepository;

    @Mock
    private CompanyRepository companyRepository;

    @Mock
    private StockRepository stockRepository;

    @Mock
    private AuthRepository authRepository;

    @Mock
    private CompanyRepresentativeAssignmentService companyRepresentativeAssignmentService;

    @Mock
    private ExchangeService exchangeService;

    @Mock
    private TradingAccountService tradingAccountService;

    @Mock
    private WalletService walletService;

    @Mock
    private PositionRepository positionRepository;

    @Mock
    private StockService stockService;

    @Mock
    private LedgerService ledgerService;

    @Mock
    private ExchangeRepository exchangeRepository;

    @Mock
    private ForexService forexService;

    @Mock
    private FxFeeService fxFeeService;

    @Mock
    private NotificationService notificationService;

    @InjectMocks
    private IpoService ipoService;

    @Test
    void shouldSubmitIpoOfferWhenPrimaryContactAndStockAreValid() {
        UUID companyId = UUID.randomUUID();
        UUID stockId = UUID.randomUUID();
        UUID primaryContactUserId = UUID.randomUUID();

        CreateIpoOfferRequest request = new CreateIpoOfferRequest(
                BigDecimal.valueOf(125.50),
                100,
                5,
                Instant.now().minusSeconds(60),
                Instant.now().plusSeconds(600)
        );

        Company company = Company.builder()
                .id(companyId)
                .name("Apple Inc")
                .status(CompanyStatus.ACTIVE)
                .build();

        Stock stock = Stock.builder()
                .id(stockId)
                .companyId(companyId)
                .symbol("AAPL")
                .exchangeId(UUID.randomUUID())
                .status(StockStatus.HALTED)
                .build();

        Exchange exchange = Exchange.builder()
                .id(stock.getExchangeId())
                .name("NYSE")
                .currency("USD")
                .build();

        when(companyRepository.findById(companyId)).thenReturn(Optional.of(company));
        when(stockRepository.findById(stockId)).thenReturn(Optional.of(stock));
        when(exchangeRepository.findById(stock.getExchangeId())).thenReturn(Optional.of(exchange));
        when(ipoOfferRepository.existsByStockIdAndStatusIn(eq(stockId), any())).thenReturn(false);
        when(ipoOfferRepository.save(any(IpoOffer.class))).thenAnswer(invocation -> {
            IpoOffer ipoOffer = invocation.getArgument(0);
            ipoOffer.setId(UUID.randomUUID());
            return ipoOffer;
        });

        IpoOfferResponse response = ipoService.submitIpoOffer(companyId, stockId, primaryContactUserId, request);

        assertThat(response.stockId()).isEqualTo(stockId);
        assertThat(response.status()).isEqualTo(IpoOfferStatus.PENDING_APPROVAL);
        assertThat(response.totalSharesOffered()).isEqualTo(500);
        assertThat(response.symbol()).isEqualTo("AAPL");
        assertThat(response.exchangeName()).isEqualTo("NYSE");
        verify(companyRepresentativeAssignmentService).assertPrimaryContactAssignment(
                companyId,
                primaryContactUserId,
                "Only an active primary contact can submit IPO offers"
        );
        verify(exchangeService).assertExchangeActive(stock.getExchangeId());
        verify(notificationService).publishAdminSync("IPO_UPDATE");
    }

    @Test
    void shouldAllowIpoSubmissionForHybridStockWithExistingCapTableShares() {
        UUID companyId = UUID.randomUUID();
        UUID stockId = UUID.randomUUID();
        UUID primaryContactUserId = UUID.randomUUID();

        CreateIpoOfferRequest request = new CreateIpoOfferRequest(
                BigDecimal.valueOf(100),
                750,
                2,
                Instant.now().minusSeconds(60),
                Instant.now().plusSeconds(600)
        );

        Company company = Company.builder().id(companyId).name("Hybrid Co").status(CompanyStatus.ACTIVE).build();
        Stock hybridStock = Stock.builder()
                .id(stockId)
                .companyId(companyId)
                .symbol("HYBRID")
                .exchangeId(UUID.randomUUID())
                .totalIssuedShares(500)
                .tradableFloatShares(500)
                .status(StockStatus.HALTED)
                .build();
        Exchange exchange = Exchange.builder().id(hybridStock.getExchangeId()).name("NSE").currency("INR").build();

        when(companyRepository.findById(companyId)).thenReturn(Optional.of(company));
        when(stockRepository.findById(stockId)).thenReturn(Optional.of(hybridStock));
        when(exchangeRepository.findById(hybridStock.getExchangeId())).thenReturn(Optional.of(exchange));
        when(ipoOfferRepository.existsByStockIdAndStatusIn(eq(stockId), any())).thenReturn(false);
        when(ipoOfferRepository.save(any(IpoOffer.class))).thenAnswer(invocation -> {
            IpoOffer offer = invocation.getArgument(0);
            offer.setId(UUID.randomUUID());
            return offer;
        });

        IpoOfferResponse response = ipoService.submitIpoOffer(companyId, stockId, primaryContactUserId, request);

        assertThat(response.totalSharesOffered()).isEqualTo(1500);
        assertThat(response.status()).isEqualTo(IpoOfferStatus.PENDING_APPROVAL);
        verify(notificationService).publishAdminSync("IPO_UPDATE");
    }

    @Test
    void shouldFetchCompanyIpoOffers() {
        UUID companyId = UUID.randomUUID();
        IpoOffer offer = IpoOffer.builder()
                .id(UUID.randomUUID())
                .companyId(companyId)
                .stockId(UUID.randomUUID())
                .submittedByUserId(UUID.randomUUID())
                .issuePrice(BigDecimal.valueOf(100))
                .sharesPerAllottee(50)
                .maxAllottees(10)
                .subscriptionStartAt(Instant.now())
                .subscriptionEndAt(Instant.now().plusSeconds(600))
                .status(IpoOfferStatus.PENDING_APPROVAL)
                .build();

        Company company = Company.builder().id(offer.getCompanyId()).name("TradeSim").status(CompanyStatus.ACTIVE).build();
        Stock stock = Stock.builder().id(offer.getStockId()).symbol("TSIM").exchangeId(UUID.randomUUID()).build();
        Exchange exchange = Exchange.builder().id(stock.getExchangeId()).name("NYSE").currency("USD").build();

        when(ipoOfferRepository.findByCompanyIdOrderByCreatedAtDesc(companyId)).thenReturn(List.of(offer));
        when(companyRepository.findById(offer.getCompanyId())).thenReturn(Optional.of(company));
        when(stockRepository.findById(offer.getStockId())).thenReturn(Optional.of(stock));
        when(exchangeRepository.findById(stock.getExchangeId())).thenReturn(Optional.of(exchange));

        List<IpoOfferResponse> responses = ipoService.fetchCompanyIpoOffers(companyId);

        assertThat(responses).hasSize(1);
        assertThat(responses.getFirst().symbol()).isEqualTo("TSIM");
        verify(ipoOfferRepository).findByCompanyIdOrderByCreatedAtDesc(companyId);
    }

    @Test
    void shouldFetchPendingIpoOffers() {
        IpoOffer offer = IpoOffer.builder()
                .id(UUID.randomUUID())
                .companyId(UUID.randomUUID())
                .stockId(UUID.randomUUID())
                .submittedByUserId(UUID.randomUUID())
                .issuePrice(BigDecimal.valueOf(100))
                .sharesPerAllottee(50)
                .maxAllottees(10)
                .subscriptionStartAt(Instant.now())
                .subscriptionEndAt(Instant.now().plusSeconds(600))
                .status(IpoOfferStatus.PENDING_APPROVAL)
                .build();

        Company company = Company.builder().id(offer.getCompanyId()).name("TradeSim").status(CompanyStatus.ACTIVE).build();
        Stock stock = Stock.builder().id(offer.getStockId()).symbol("TSIM").exchangeId(UUID.randomUUID()).build();
        Exchange exchange = Exchange.builder().id(stock.getExchangeId()).name("NYSE").currency("USD").build();

        when(ipoOfferRepository.findByStatusOrderByCreatedAtDesc(IpoOfferStatus.PENDING_APPROVAL)).thenReturn(List.of(offer));
        when(companyRepository.findById(offer.getCompanyId())).thenReturn(Optional.of(company));
        when(stockRepository.findById(offer.getStockId())).thenReturn(Optional.of(stock));
        when(exchangeRepository.findById(stock.getExchangeId())).thenReturn(Optional.of(exchange));

        List<IpoOfferResponse> responses = ipoService.fetchPendingIpoOffers();

        assertThat(responses).hasSize(1);
        assertThat(responses.getFirst().symbol()).isEqualTo("TSIM");
        verify(ipoOfferRepository).findByStatusOrderByCreatedAtDesc(IpoOfferStatus.PENDING_APPROVAL);
    }

    @Test
    void shouldFetchReadyForAllotmentIpoOffers() {
        IpoOffer offer = IpoOffer.builder()
                .id(UUID.randomUUID())
                .companyId(UUID.randomUUID())
                .stockId(UUID.randomUUID())
                .submittedByUserId(UUID.randomUUID())
                .issuePrice(BigDecimal.valueOf(100))
                .sharesPerAllottee(50)
                .maxAllottees(10)
                .subscriptionStartAt(Instant.now().minusSeconds(1200))
                .subscriptionEndAt(Instant.now().minusSeconds(600))
                .status(IpoOfferStatus.SUBSCRIPTION_OPEN)
                .build();

        Company company = Company.builder().id(offer.getCompanyId()).name("TradeSim").status(CompanyStatus.ACTIVE).build();
        Stock stock = Stock.builder().id(offer.getStockId()).symbol("TSIM").exchangeId(UUID.randomUUID()).build();
        Exchange exchange = Exchange.builder().id(stock.getExchangeId()).name("NYSE").currency("USD").build();

        when(ipoOfferRepository.findByStatusOrderByCreatedAtAsc(IpoOfferStatus.SUBSCRIPTION_OPEN)).thenReturn(List.of(offer));
        when(companyRepository.findById(offer.getCompanyId())).thenReturn(Optional.of(company));
        when(stockRepository.findById(offer.getStockId())).thenReturn(Optional.of(stock));
        when(exchangeRepository.findById(stock.getExchangeId())).thenReturn(Optional.of(exchange));

        List<IpoOfferResponse> responses = ipoService.fetchReadyForAllotmentIpoOffers();

        assertThat(responses).hasSize(1);
        assertThat(responses.getFirst().symbol()).isEqualTo("TSIM");
        verify(ipoOfferRepository).findByStatusOrderByCreatedAtAsc(IpoOfferStatus.SUBSCRIPTION_OPEN);
    }

    @Test
    void shouldApprovePendingIpoOffer() {
        UUID ipoOfferId = UUID.randomUUID();
        UUID companyId = UUID.randomUUID();
        UUID stockId = UUID.randomUUID();
        UUID adminUserId = UUID.randomUUID();
        UUID submittedByUserId = UUID.randomUUID();

        IpoOffer ipoOffer = IpoOffer.builder()
                .id(ipoOfferId)
                .companyId(companyId)
                .stockId(stockId)
                .submittedByUserId(submittedByUserId)
                .issuePrice(BigDecimal.valueOf(125.50))
                .sharesPerAllottee(100)
                .maxAllottees(5)
                .subscriptionStartAt(Instant.now().minusSeconds(60))
                .subscriptionEndAt(Instant.now().plusSeconds(600))
                .status(IpoOfferStatus.PENDING_APPROVAL)
                .build();

        Company company = Company.builder()
                .id(companyId)
                .name("Apple Inc")
                .status(CompanyStatus.ACTIVE)
                .build();

        Stock stock = Stock.builder()
                .id(stockId)
                .symbol("AAPL")
                .companyId(companyId)
                .exchangeId(UUID.randomUUID())
                .status(StockStatus.HALTED)
                .build();

        Exchange exchange = Exchange.builder()
                .id(stock.getExchangeId())
                .name("NYSE")
                .currency("USD")
                .build();

        when(ipoOfferRepository.findById(ipoOfferId)).thenReturn(Optional.of(ipoOffer));
        when(companyRepository.findById(companyId)).thenReturn(Optional.of(company));
        when(stockRepository.findById(stockId)).thenReturn(Optional.of(stock));
        when(exchangeRepository.findById(stock.getExchangeId())).thenReturn(Optional.of(exchange));
        when(ipoOfferRepository.save(any(IpoOffer.class))).thenAnswer(invocation -> invocation.getArgument(0));

        IpoOfferResponse response = ipoService.approveIpoOffer(ipoOfferId, adminUserId);

        assertThat(response.status()).isEqualTo(IpoOfferStatus.SUBSCRIPTION_OPEN);
        assertThat(response.reviewedByUserId()).isEqualTo(adminUserId);
        verify(notificationService).notifyUser(
                eq(submittedByUserId),
                eq("Your IPO offer for AAPL has been approved."),
                eq(ipoOfferId.toString()),
                eq(NotificationType.IPO_REQUEST),
                eq("/app/representative/" + companyId + "/ipo?tab=OVERVIEW")
        );
    }

    @Test
    void shouldRejectPendingIpoOfferAndNotifySubmitter() {
        UUID ipoOfferId = UUID.randomUUID();
        UUID companyId = UUID.randomUUID();
        UUID stockId = UUID.randomUUID();
        UUID adminUserId = UUID.randomUUID();
        UUID submittedByUserId = UUID.randomUUID();

        IpoOffer ipoOffer = IpoOffer.builder()
                .id(ipoOfferId)
                .companyId(companyId)
                .stockId(stockId)
                .submittedByUserId(submittedByUserId)
                .issuePrice(BigDecimal.valueOf(125.50))
                .sharesPerAllottee(100)
                .maxAllottees(5)
                .subscriptionStartAt(Instant.now().minusSeconds(60))
                .subscriptionEndAt(Instant.now().plusSeconds(600))
                .status(IpoOfferStatus.PENDING_APPROVAL)
                .build();

        Company company = Company.builder().id(companyId).name("Apple Inc").status(CompanyStatus.ACTIVE).build();
        Stock stock = Stock.builder().id(stockId).symbol("AAPL").companyId(companyId).exchangeId(UUID.randomUUID()).status(StockStatus.HALTED).build();
        Exchange exchange = Exchange.builder().id(stock.getExchangeId()).name("NYSE").currency("USD").build();

        when(ipoOfferRepository.findById(ipoOfferId)).thenReturn(Optional.of(ipoOffer));
        when(companyRepository.findById(companyId)).thenReturn(Optional.of(company));
        when(stockRepository.findById(stockId)).thenReturn(Optional.of(stock));
        when(exchangeRepository.findById(stock.getExchangeId())).thenReturn(Optional.of(exchange));
        when(ipoOfferRepository.save(any(IpoOffer.class))).thenAnswer(invocation -> invocation.getArgument(0));

        IpoOfferResponse response = ipoService.rejectIpoOffer(ipoOfferId, "Incomplete filing", adminUserId);

        assertThat(response.status()).isEqualTo(IpoOfferStatus.REJECTED);
        assertThat(response.rejectionReason()).isEqualTo("Incomplete filing");
        verify(notificationService).notifyUser(
                eq(submittedByUserId),
                eq("Your IPO offer for AAPL has been rejected."),
                eq(ipoOfferId.toString()),
                eq(NotificationType.IPO_REQUEST),
                eq("/app/representative/" + companyId + "/ipo?tab=HISTORY")
        );
    }

    @Test
    void shouldLockFundsWhenUserSubscribesToOpenIpo() {
        UUID ipoOfferId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        UUID stockId = UUID.randomUUID();

        IpoOffer ipoOffer = IpoOffer.builder()
                .id(ipoOfferId)
                .companyId(UUID.randomUUID())
                .stockId(stockId)
                .submittedByUserId(UUID.randomUUID())
                .issuePrice(BigDecimal.valueOf(100))
                .sharesPerAllottee(50)
                .maxAllottees(5)
                .subscriptionStartAt(Instant.now().minusSeconds(60))
                .subscriptionEndAt(Instant.now().plusSeconds(600))
                .status(IpoOfferStatus.SUBSCRIPTION_OPEN)
                .build();

        User user = User.builder()
                .id(userId)
                .username("ipo_user")
                .email("user@example.com")
                .role(Role.USER)
                .countryCode("US")
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        TradingAccount tradingAccount = TradingAccount.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .baseCurrency("USD")
                .marginLoan(BigDecimal.ZERO)
                .leverage(5)
                .maintenanceMarginPercent(BigDecimal.valueOf(25))
                .build();

        Wallet wallet = Wallet.builder().id(UUID.randomUUID()).build();
        WalletBucket bucket = WalletBucket.builder().balance(BigDecimal.valueOf(100000)).lockedBalance(BigDecimal.ZERO).build();

        Stock stock = Stock.builder().id(stockId).exchangeId(UUID.randomUUID()).build();
        Exchange exchange = Exchange.builder().currency("USD").build();

        when(ipoOfferRepository.findById(ipoOfferId)).thenReturn(Optional.of(ipoOffer));
        when(authRepository.findById(userId)).thenReturn(Optional.of(user));
        when(ipoSubscriptionRepository.existsByIpoOfferIdAndUserId(ipoOfferId, userId)).thenReturn(false);
        when(tradingAccountService.getTradingAccountByUserIdForUpdate(userId)).thenReturn(tradingAccount);

        when(walletService.getWalletByUserId(userId)).thenReturn(wallet);
        when(walletService.getBucketForUpdate(wallet.getId(), "USD")).thenReturn(bucket);

        when(stockRepository.findById(stockId)).thenReturn(Optional.of(stock));
        when(exchangeRepository.findById(stock.getExchangeId())).thenReturn(Optional.of(exchange));
        when(forexService.convert(any(), any(), any())).thenAnswer(invocation -> invocation.getArgument(0));
        when(fxFeeService.calculateConversionFee(any(), any(), any())).thenReturn(BigDecimal.ZERO);
        when(ipoSubscriptionRepository.save(any(IpoSubscription.class))).thenAnswer(invocation -> {
            IpoSubscription subscription = invocation.getArgument(0);
            subscription.setId(UUID.randomUUID());
            return subscription;
        });

        IpoSubscriptionResponse response = ipoService.subscribeToIpo(ipoOfferId, userId);

        assertThat(response.status()).isEqualTo(IpoSubscriptionStatus.SUBMITTED);
        assertThat(response.lockedAmount()).isEqualByComparingTo(BigDecimal.valueOf(5000));
        assertThat(bucket.getLockedBalance()).isEqualByComparingTo(BigDecimal.valueOf(5000));
        verify(ledgerService).recordIpoSubscriptionLock(bucket, tradingAccount, BigDecimal.valueOf(5000), stockId, ipoOfferId);
    }

    @Test
    void shouldFinalizeIpoOfferAndActivateStockWhenEnoughSubscriptionsExist() {
        UUID ipoOfferId = UUID.randomUUID();
        UUID companyId = UUID.randomUUID();
        UUID stockId = UUID.randomUUID();
        UUID adminUserId = UUID.randomUUID();
        UUID submittedByUserId = UUID.randomUUID();
        UUID userOneId = UUID.randomUUID();
        UUID userTwoId = UUID.randomUUID();

        IpoOffer ipoOffer = IpoOffer.builder()
                .id(ipoOfferId)
                .companyId(companyId)
                .stockId(stockId)
                .submittedByUserId(submittedByUserId)
                .issuePrice(BigDecimal.valueOf(100))
                .sharesPerAllottee(50)
                .maxAllottees(2)
                .subscriptionStartAt(Instant.now().minusSeconds(600))
                .subscriptionEndAt(Instant.now().minusSeconds(60))
                .status(IpoOfferStatus.SUBSCRIPTION_OPEN)
                .build();

        Company company = Company.builder()
                .id(companyId)
                .name("TradeSim Motors Limited")
                .status(CompanyStatus.ACTIVE)
                .build();

        Stock stock = Stock.builder()
                .id(stockId)
                .companyId(companyId)
                .exchangeId(UUID.randomUUID())
                .symbol("TS_MOTORS")
                .lastTradedPrice(BigDecimal.valueOf(250.50))
                .sector(Sector.INDUSTRIALS)
                .status(StockStatus.HALTED)
                .build();

        IpoSubscription subscriptionOne = IpoSubscription.builder()
                .id(UUID.randomUUID())
                .ipoOfferId(ipoOfferId)
                .userId(userOneId)
                .lockedAmount(BigDecimal.valueOf(5000))
                .allottedShares(0)
                .status(IpoSubscriptionStatus.SUBMITTED)
                .build();

        IpoSubscription subscriptionTwo = IpoSubscription.builder()
                .id(UUID.randomUUID())
                .ipoOfferId(ipoOfferId)
                .userId(userTwoId)
                .lockedAmount(BigDecimal.valueOf(5000))
                .allottedShares(0)
                .status(IpoSubscriptionStatus.SUBMITTED)
                .build();

        TradingAccount tradingAccountOne = TradingAccount.builder()
                .id(UUID.randomUUID())
                .userId(userOneId)
                .baseCurrency("INR")
                .marginLoan(BigDecimal.ZERO)
                .leverage(5)
                .build();

        TradingAccount tradingAccountTwo = TradingAccount.builder()
                .id(UUID.randomUUID())
                .userId(userTwoId)
                .baseCurrency("INR")
                .marginLoan(BigDecimal.ZERO)
                .leverage(5)
                .build();

        User user1 = User.builder().id(userOneId).countryCode("US").build();
        User user2 = User.builder().id(userTwoId).countryCode("US").build();

        Wallet wallet1 = Wallet.builder().id(UUID.randomUUID()).build();
        WalletBucket bucket1 = WalletBucket.builder().balance(BigDecimal.valueOf(10000)).lockedBalance(BigDecimal.valueOf(5000)).build();

        Wallet wallet2 = Wallet.builder().id(UUID.randomUUID()).build();
        WalletBucket bucket2 = WalletBucket.builder().balance(BigDecimal.valueOf(12000)).lockedBalance(BigDecimal.valueOf(5000)).build();

        Exchange exchange = Exchange.builder().id(UUID.randomUUID()).name("NYSE").currency("USD").build();

        StockResponse activatedStock = new StockResponse(
                stockId,
                "TS_MOTORS",
                "TradeSim Motors Limited",
                BigDecimal.valueOf(250.50),
                Sector.INDUSTRIALS,
                StockStatus.ACTIVE,
                0L,
                BigDecimal.ZERO,
                MarketCapCategory.UNKNOWN,
                "USD",
                exchange.getId()
        );

        when(ipoOfferRepository.findById(ipoOfferId)).thenReturn(Optional.of(ipoOffer));
        when(companyRepository.findById(companyId)).thenReturn(Optional.of(company));
        when(stockRepository.findById(stockId)).thenReturn(Optional.of(stock));
        when(exchangeRepository.findById(stock.getExchangeId())).thenReturn(Optional.of(exchange));
        when(ipoSubscriptionRepository.findByIpoOfferIdOrderByCreatedAtAsc(ipoOfferId)).thenReturn(List.of(subscriptionOne, subscriptionTwo));

        when(tradingAccountService.getTradingAccountByUserIdForUpdate(userOneId)).thenReturn(tradingAccountOne);
        when(tradingAccountService.getTradingAccountByUserIdForUpdate(userTwoId)).thenReturn(tradingAccountTwo);

        when(authRepository.findById(userOneId)).thenReturn(Optional.of(user1));
        when(authRepository.findById(userTwoId)).thenReturn(Optional.of(user2));

        when(walletService.getWalletByUserId(userOneId)).thenReturn(wallet1);
        when(walletService.getWalletByUserId(userTwoId)).thenReturn(wallet2);
        when(walletService.getBucketForUpdate(wallet1.getId(), "INR")).thenReturn(bucket1);
        when(walletService.getBucketForUpdate(wallet2.getId(), "INR")).thenReturn(bucket2);

        when(positionRepository.findByUserIdAndStockId(userOneId, stockId)).thenReturn(Optional.empty());
        when(positionRepository.findByUserIdAndStockId(userTwoId, stockId)).thenReturn(Optional.empty());
        when(forexService.convert(any(), any(), any())).thenAnswer(invocation -> invocation.getArgument(0));
        when(fxFeeService.calculateConversionFee(any(), any(), any())).thenReturn(BigDecimal.ZERO);
        when(stockService.activateStockFromIpoAllotment(stockId, 100, 100)).thenReturn(activatedStock);
        when(ipoOfferRepository.save(any(IpoOffer.class))).thenAnswer(invocation -> invocation.getArgument(0));

        IpoOfferResponse response = ipoService.finalizeIpoOffer(ipoOfferId, adminUserId);

        assertThat(response.status()).isEqualTo(IpoOfferStatus.ALLOTTED);
        assertThat(response.finalizedByUserId()).isEqualTo(adminUserId);
        assertThat(bucket1.getBalance()).isEqualByComparingTo(BigDecimal.valueOf(5000));
        assertThat(bucket1.getLockedBalance()).isEqualByComparingTo(BigDecimal.ZERO);
        assertThat(bucket2.getBalance()).isEqualByComparingTo(BigDecimal.valueOf(7000));
        assertThat(bucket2.getLockedBalance()).isEqualByComparingTo(BigDecimal.ZERO);

        ArgumentCaptor<Position> positionCaptor = ArgumentCaptor.forClass(Position.class);
        verify(positionRepository, times(2)).save(positionCaptor.capture());

        List<Position> savedPositions = positionCaptor.getAllValues();
        assertThat(savedPositions).hasSize(2);
        assertThat(savedPositions.get(0).getQuantity()).isEqualTo(50);
        assertThat(savedPositions.get(1).getQuantity()).isEqualTo(50);

        verify(ledgerService, times(2)).recordIpoAllotmentDebit(any(WalletBucket.class), any(TradingAccount.class), eq(BigDecimal.valueOf(5000)), eq(stockId), eq(ipoOfferId));
        verify(stockService).activateStockFromIpoAllotment(stockId, 100, 100);
        verify(ipoSubscriptionRepository).saveAll(anyList());
        verify(notificationService).notifyUser(
                eq(submittedByUserId),
                eq("Your IPO offer for TS_MOTORS has been finalized."),
                eq(ipoOfferId.toString()),
                eq(NotificationType.IPO_REQUEST),
                eq("/app/representative/" + companyId + "/ipo?tab=HISTORY")
        );
        verify(notificationService, times(2)).notifyUser(
                any(UUID.class),
                contains("Congratulations! You were allotted 50 shares in the TS_MOTORS IPO."),
                anyString(),
                eq(NotificationType.IPO_ALLOTMENT),
                eq("/app/ipo?tab=APPLIED")
        );
    }

    @Test
    void shouldNotifyBothWinnersAndLosersOnOversubscribedIpoFinalization() {
        UUID ipoOfferId = UUID.randomUUID();
        UUID companyId = UUID.randomUUID();
        UUID stockId = UUID.randomUUID();
        UUID adminUserId = UUID.randomUUID();
        UUID submittedByUserId = UUID.randomUUID();
        UUID userOneId = UUID.randomUUID();
        UUID userTwoId = UUID.randomUUID();

        IpoOffer ipoOffer = IpoOffer.builder()
                .id(ipoOfferId)
                .companyId(companyId)
                .stockId(stockId)
                .submittedByUserId(submittedByUserId)
                .issuePrice(BigDecimal.valueOf(100))
                .sharesPerAllottee(10)
                .maxAllottees(1)
                .subscriptionStartAt(Instant.now().minusSeconds(600))
                .subscriptionEndAt(Instant.now().minusSeconds(60))
                .status(IpoOfferStatus.SUBSCRIPTION_OPEN)
                .build();

        Company company = Company.builder().id(companyId).name("Acme").status(CompanyStatus.ACTIVE).build();
        Stock stock = Stock.builder().id(stockId).companyId(companyId).exchangeId(UUID.randomUUID()).symbol("ACME").status(StockStatus.HALTED).build();
        Exchange exchange = Exchange.builder().id(stock.getExchangeId()).name("NSE").currency("INR").build();

        IpoSubscription subOne = IpoSubscription.builder().id(UUID.randomUUID()).ipoOfferId(ipoOfferId).userId(userOneId).lockedAmount(BigDecimal.valueOf(1000)).allottedShares(0).status(IpoSubscriptionStatus.SUBMITTED).build();
        IpoSubscription subTwo = IpoSubscription.builder().id(UUID.randomUUID()).ipoOfferId(ipoOfferId).userId(userTwoId).lockedAmount(BigDecimal.valueOf(1000)).allottedShares(0).status(IpoSubscriptionStatus.SUBMITTED).build();

        TradingAccount accOne = TradingAccount.builder().id(UUID.randomUUID()).userId(userOneId).baseCurrency("INR").marginLoan(BigDecimal.ZERO).leverage(5).build();
        TradingAccount accTwo = TradingAccount.builder().id(UUID.randomUUID()).userId(userTwoId).baseCurrency("INR").marginLoan(BigDecimal.ZERO).leverage(5).build();

        User u1 = User.builder().id(userOneId).countryCode("US").build();
        User u2 = User.builder().id(userTwoId).countryCode("US").build();

        Wallet w1 = Wallet.builder().id(UUID.randomUUID()).build();
        WalletBucket b1 = WalletBucket.builder().balance(BigDecimal.valueOf(5000)).lockedBalance(BigDecimal.valueOf(1000)).build();
        Wallet w2 = Wallet.builder().id(UUID.randomUUID()).build();
        WalletBucket b2 = WalletBucket.builder().balance(BigDecimal.valueOf(5000)).lockedBalance(BigDecimal.valueOf(1000)).build();

        when(ipoOfferRepository.findById(ipoOfferId)).thenReturn(Optional.of(ipoOffer));
        when(companyRepository.findById(companyId)).thenReturn(Optional.of(company));
        when(stockRepository.findById(stockId)).thenReturn(Optional.of(stock));
        when(exchangeRepository.findById(stock.getExchangeId())).thenReturn(Optional.of(exchange));
        when(ipoSubscriptionRepository.findByIpoOfferIdOrderByCreatedAtAsc(ipoOfferId)).thenReturn(List.of(subOne, subTwo));
        when(tradingAccountService.getTradingAccountByUserIdForUpdate(userOneId)).thenReturn(accOne);
        when(tradingAccountService.getTradingAccountByUserIdForUpdate(userTwoId)).thenReturn(accTwo);
        when(authRepository.findById(userOneId)).thenReturn(Optional.of(u1));
        when(authRepository.findById(userTwoId)).thenReturn(Optional.of(u2));
        when(walletService.getWalletByUserId(userOneId)).thenReturn(w1);
        when(walletService.getWalletByUserId(userTwoId)).thenReturn(w2);
        when(walletService.getBucketForUpdate(w1.getId(), "INR")).thenReturn(b1);
        when(walletService.getBucketForUpdate(w2.getId(), "INR")).thenReturn(b2);
        when(positionRepository.findByUserIdAndStockId(any(), eq(stockId))).thenReturn(Optional.empty());
        when(forexService.convert(any(), any(), any())).thenAnswer(invocation -> invocation.getArgument(0));
        when(fxFeeService.calculateConversionFee(any(), any(), any())).thenReturn(BigDecimal.ZERO);
        when(ipoOfferRepository.save(any(IpoOffer.class))).thenAnswer(invocation -> invocation.getArgument(0));

        ipoService.finalizeIpoOffer(ipoOfferId, adminUserId);

        verify(notificationService).notifyUser(
                any(UUID.class),
                contains("Congratulations! You were allotted 10 shares in the ACME IPO."),
                anyString(),
                eq(NotificationType.IPO_ALLOTMENT),
                eq("/app/ipo?tab=APPLIED")
        );
        verify(notificationService).notifyUser(
                any(UUID.class),
                contains("You were not allotted shares in the ACME IPO."),
                anyString(),
                eq(NotificationType.IPO_ALLOTMENT),
                eq("/app/ipo?tab=APPLIED")
        );
    }

    @Test
    void shouldRejectFinalizationWhenSubscriptionCountIsLessThanConfiguredMaxAllottees() {
        UUID ipoOfferId = UUID.randomUUID();
        UUID companyId = UUID.randomUUID();
        UUID stockId = UUID.randomUUID();

        IpoOffer ipoOffer = IpoOffer.builder()
                .id(ipoOfferId)
                .companyId(companyId)
                .stockId(stockId)
                .submittedByUserId(UUID.randomUUID())
                .issuePrice(BigDecimal.valueOf(100))
                .sharesPerAllottee(50)
                .maxAllottees(3)
                .subscriptionStartAt(Instant.now().minusSeconds(600))
                .subscriptionEndAt(Instant.now().minusSeconds(60))
                .status(IpoOfferStatus.SUBSCRIPTION_OPEN)
                .build();

        Company company = Company.builder()
                .id(companyId)
                .status(CompanyStatus.ACTIVE)
                .build();

        Stock stock = Stock.builder()
                .id(stockId)
                .companyId(companyId)
                .exchangeId(UUID.randomUUID())
                .status(StockStatus.HALTED)
                .build();

        Exchange exchange = Exchange.builder().currency("USD").build();

        when(ipoOfferRepository.findById(ipoOfferId)).thenReturn(Optional.of(ipoOffer));
        when(companyRepository.findById(companyId)).thenReturn(Optional.of(company));
        when(stockRepository.findById(stockId)).thenReturn(Optional.of(stock));
        when(exchangeRepository.findById(stock.getExchangeId())).thenReturn(Optional.of(exchange));
        when(ipoSubscriptionRepository.findByIpoOfferIdOrderByCreatedAtAsc(ipoOfferId)).thenReturn(List.of(
                IpoSubscription.builder().id(UUID.randomUUID()).ipoOfferId(ipoOfferId).userId(UUID.randomUUID()).lockedAmount(BigDecimal.valueOf(5000)).allottedShares(0).status(IpoSubscriptionStatus.SUBMITTED).build(),
                IpoSubscription.builder().id(UUID.randomUUID()).ipoOfferId(ipoOfferId).userId(UUID.randomUUID()).lockedAmount(BigDecimal.valueOf(5000)).allottedShares(0).status(IpoSubscriptionStatus.SUBMITTED).build()
        ));

        BusinessException exception = assertThrows(BusinessException.class, () -> ipoService.finalizeIpoOffer(ipoOfferId, UUID.randomUUID()));

        assertThat(exception.getMessage()).isEqualTo("Not enough subscriptions to finalize this IPO offer. Current Subscriptions: 2, Required: 3");
        verify(stockService, never()).activateStockFromIpoAllotment(any(), anyInt(), anyInt());
    }

    @Test
    void shouldRejectIpoSubmissionWhenExchangeIsInactive() {
        UUID companyId = UUID.randomUUID();
        UUID stockId = UUID.randomUUID();
        UUID primaryContactUserId = UUID.randomUUID();
        UUID exchangeId = UUID.randomUUID();

        CreateIpoOfferRequest request = new CreateIpoOfferRequest(
                BigDecimal.valueOf(125.50),
                100,
                5,
                Instant.now().minusSeconds(60),
                Instant.now().plusSeconds(600)
        );

        Company company = Company.builder()
                .id(companyId)
                .status(CompanyStatus.ACTIVE)
                .build();

        Stock stock = Stock.builder()
                .id(stockId)
                .companyId(companyId)
                .exchangeId(exchangeId)
                .status(StockStatus.HALTED)
                .build();

        when(companyRepository.findById(companyId)).thenReturn(Optional.of(company));
        when(stockRepository.findById(stockId)).thenReturn(Optional.of(stock));
        doThrow(ExchangeException.conflict("Exchange is not active")).when(exchangeService).assertExchangeActive(exchangeId);

        BusinessException exception = assertThrows(BusinessException.class, () -> ipoService.submitIpoOffer(companyId, stockId, primaryContactUserId, request));

        assertThat(exception.getMessage()).isEqualTo("Exchange is not active");
    }

    @Test
    void shouldFetchSubscriptionsForOfferWhenAdmin() {
        UUID ipoOfferId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        UUID companyId = UUID.randomUUID();

        IpoOffer ipoOffer = IpoOffer.builder().id(ipoOfferId).companyId(companyId).stockId(UUID.randomUUID()).build();
        User admin = User.builder().id(adminId).role(Role.ADMIN).build();

        Stock stock = Stock.builder().id(ipoOffer.getStockId()).exchangeId(UUID.randomUUID()).build();
        Exchange exchange = Exchange.builder().currency("USD").build();

        IpoSubscription subscription = IpoSubscription.builder().id(UUID.randomUUID()).ipoOfferId(ipoOfferId).build();

        when(ipoOfferRepository.findById(ipoOfferId)).thenReturn(Optional.of(ipoOffer));
        when(authRepository.findById(adminId)).thenReturn(Optional.of(admin));
        when(ipoSubscriptionRepository.findByIpoOfferIdOrderByCreatedAtAsc(ipoOfferId)).thenReturn(List.of(subscription));
        when(stockRepository.findById(ipoOffer.getStockId())).thenReturn(Optional.of(stock));
        when(exchangeRepository.findById(stock.getExchangeId())).thenReturn(Optional.of(exchange));

        List<IpoSubscriptionResponse> responses = ipoService.fetchSubscriptionsForOffer(ipoOfferId, adminId);

        assertThat(responses).hasSize(1);
        verify(companyRepresentativeAssignmentService, never()).assertActiveRepresentativeAssignment(any(), any());
    }

    @Test
    void shouldFetchSubscriptionsForOfferWhenAssignedCompanyRepresentative() {
        UUID ipoOfferId = UUID.randomUUID();
        UUID crId = UUID.randomUUID();
        UUID companyId = UUID.randomUUID();

        IpoOffer ipoOffer = IpoOffer.builder().id(ipoOfferId).companyId(companyId).stockId(UUID.randomUUID()).build();
        User cr = User.builder().id(crId).role(Role.COMPANY_REPRESENTATIVE).build();

        Stock stock = Stock.builder().id(ipoOffer.getStockId()).exchangeId(UUID.randomUUID()).build();
        Exchange exchange = Exchange.builder().currency("USD").build();

        IpoSubscription subscription = IpoSubscription.builder().id(UUID.randomUUID()).ipoOfferId(ipoOfferId).build();

        when(ipoOfferRepository.findById(ipoOfferId)).thenReturn(Optional.of(ipoOffer));
        when(authRepository.findById(crId)).thenReturn(Optional.of(cr));
        when(ipoSubscriptionRepository.findByIpoOfferIdOrderByCreatedAtAsc(ipoOfferId)).thenReturn(List.of(subscription));
        when(stockRepository.findById(ipoOffer.getStockId())).thenReturn(Optional.of(stock));
        when(exchangeRepository.findById(stock.getExchangeId())).thenReturn(Optional.of(exchange));
        doNothing().when(companyRepresentativeAssignmentService).assertActiveRepresentativeAssignment(companyId, crId);

        List<IpoSubscriptionResponse> responses = ipoService.fetchSubscriptionsForOffer(ipoOfferId, crId);

        assertThat(responses).hasSize(1);
        verify(companyRepresentativeAssignmentService).assertActiveRepresentativeAssignment(companyId, crId);
    }

    @Test
    void shouldThrowWhenFetchingSubscriptionsAsUnassignedCompanyRepresentative() {
        UUID ipoOfferId = UUID.randomUUID();
        UUID crId = UUID.randomUUID();
        UUID companyId = UUID.randomUUID();

        IpoOffer ipoOffer = IpoOffer.builder().id(ipoOfferId).companyId(companyId).build();
        User cr = User.builder().id(crId).role(Role.COMPANY_REPRESENTATIVE).build();

        when(ipoOfferRepository.findById(ipoOfferId)).thenReturn(Optional.of(ipoOffer));
        when(authRepository.findById(crId)).thenReturn(Optional.of(cr));
        doThrow(CompanyException.forbidden("Only an active assigned company representative can perform this action"))
                .when(companyRepresentativeAssignmentService).assertActiveRepresentativeAssignment(companyId, crId);

        BusinessException exception = assertThrows(BusinessException.class, () -> ipoService.fetchSubscriptionsForOffer(ipoOfferId, crId));

        assertThat(exception.getMessage()).isEqualTo("Only an active assigned company representative can perform this action");
        verify(ipoSubscriptionRepository, never()).findByIpoOfferIdOrderByCreatedAtAsc(any());
    }
}