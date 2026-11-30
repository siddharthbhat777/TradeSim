package com.siddharth.tradesim_backend.bot;

import com.siddharth.tradesim_backend.auth.enums.AccountStatus;
import com.siddharth.tradesim_backend.auth.enums.Role;
import com.siddharth.tradesim_backend.auth.model.User;
import com.siddharth.tradesim_backend.auth.repository.AuthRepository;
import com.siddharth.tradesim_backend.bot.enums.BotArchetype;
import com.siddharth.tradesim_backend.bot.model.BotProfile;
import com.siddharth.tradesim_backend.bot.repository.BotProfileRepository;
import com.siddharth.tradesim_backend.bot.repository.BotSimulationConfigRepository;
import com.siddharth.tradesim_backend.bot.service.BotIdentityGenerator;
import com.siddharth.tradesim_backend.bot.service.BotInventoryService;
import com.siddharth.tradesim_backend.bot.service.CorporateBotEngine;
import com.siddharth.tradesim_backend.bot.service.CorporateGovernanceEvaluator;
import com.siddharth.tradesim_backend.company.enums.CompanyRepresentativeAssignmentRole;
import com.siddharth.tradesim_backend.company.enums.CompanyRepresentativeAssignmentStatus;
import com.siddharth.tradesim_backend.company.model.CompanyRepresentativeAssignment;
import com.siddharth.tradesim_backend.company.repository.CompanyRepository;
import com.siddharth.tradesim_backend.company.repository.CompanyRepresentativeAssignmentRepository;
import com.siddharth.tradesim_backend.exchange.ExchangeRepository;
import com.siddharth.tradesim_backend.exchange.ExchangeService;
import com.siddharth.tradesim_backend.exchange.model.Exchange;
import com.siddharth.tradesim_backend.ipo.IpoService;
import com.siddharth.tradesim_backend.ipo.enums.IpoOfferStatus;
import com.siddharth.tradesim_backend.ipo.model.IpoOffer;
import com.siddharth.tradesim_backend.ipo.repository.IpoOfferRepository;
import com.siddharth.tradesim_backend.ipo.repository.IpoSubscriptionRepository;
import com.siddharth.tradesim_backend.listing.ListingRequestRepository;
import com.siddharth.tradesim_backend.listing.ListingService;
import com.siddharth.tradesim_backend.listing.enums.ListingStatus;
import com.siddharth.tradesim_backend.listing.model.ListingRequest;
import com.siddharth.tradesim_backend.order.repository.OrderRepository;
import com.siddharth.tradesim_backend.order.service.OrderService;
import com.siddharth.tradesim_backend.position.PositionRepository;
import com.siddharth.tradesim_backend.stock.StockRepository;
import com.siddharth.tradesim_backend.wallet.WalletService;
import com.siddharth.tradesim_backend.wallet.repository.WalletRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CorporateBotEngineTest {

    @Mock private BotSimulationConfigRepository configRepository;
    @Mock private BotProfileRepository botProfileRepository;
    @Mock private AuthRepository authRepository;
    @Mock private CompanyRepository companyRepository;
    @Mock private CompanyRepresentativeAssignmentRepository assignmentRepository;
    @Mock private ExchangeRepository exchangeRepository;
    @Mock private ExchangeService exchangeService;
    @Mock private StockRepository stockRepository;
    @Mock private ListingRequestRepository listingRequestRepository;
    @Mock private ListingService listingService;
    @Mock private IpoOfferRepository ipoOfferRepository;
    @Mock private IpoSubscriptionRepository ipoSubscriptionRepository;
    @Mock private IpoService ipoService;
    @Mock private WalletRepository walletRepository;
    @Mock private WalletService walletService;
    @Mock private PositionRepository positionRepository;
    @Mock private OrderRepository orderRepository;
    @Mock private OrderService orderService;
    @Mock private BotInventoryService botInventoryService;
    @Mock private BotIdentityGenerator botIdentityGenerator;

    private CorporateBotEngine engine;
    private Instant fixedNow;

    @BeforeEach
    void setUp() {
        fixedNow = Instant.parse("2026-12-01T10:00:00Z");
        Clock clock = Clock.fixed(fixedNow, ZoneOffset.UTC);

        engine = new CorporateBotEngine(
                configRepository,
                botProfileRepository,
                authRepository,
                companyRepository,
                assignmentRepository,
                exchangeRepository,
                exchangeService,
                stockRepository,
                listingRequestRepository,
                listingService,
                ipoOfferRepository,
                ipoSubscriptionRepository,
                ipoService,
                walletRepository,
                walletService,
                positionRepository,
                orderRepository,
                orderService,
                botInventoryService,
                botIdentityGenerator,
                new CorporateGovernanceEvaluator(),
                clock
        );
    }

    @Test
    void shouldNeverOverrideHumanPrimaryContactDuringInternalReview() {
        UUID companyId = UUID.randomUUID();
        UUID humanPcId = UUID.randomUUID();
        ListingRequest draft = ListingRequest.builder()
                .id(UUID.randomUUID())
                .companyId(companyId)
                .symbol("DECAERO")
                .referencePrice(new BigDecimal("450.00"))
                .priceBandPercent(new BigDecimal("15.00"))
                .status(ListingStatus.PENDING_INTERNAL_REVIEW)
                .build();
        draft.setCreatedAt(fixedNow.minusSeconds(60));

        CompanyRepresentativeAssignment humanAssignment = CompanyRepresentativeAssignment.builder()
                .companyId(companyId)
                .userId(humanPcId)
                .assignmentRole(CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT)
                .status(CompanyRepresentativeAssignmentStatus.ACTIVE)
                .build();

        User humanPc = User.builder().id(humanPcId).username("human_ceo").bot(false).accountStatus(AccountStatus.ACTIVE).build();

        when(listingRequestRepository.findWithCapTableByStatusOrderByCreatedAtAsc(ListingStatus.PENDING_INTERNAL_REVIEW))
                .thenReturn(List.of(draft));
        when(assignmentRepository.findByCompanyIdAndStatusAndAssignmentRole(
                companyId,
                CompanyRepresentativeAssignmentStatus.ACTIVE,
                CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT
        )).thenReturn(Optional.of(humanAssignment));
        when(authRepository.findById(humanPcId)).thenReturn(Optional.of(humanPc));

        engine.processPendingInternalReviews();

        verifyNoInteractions(listingService);
    }

    @Test
    void botPrimaryContactShouldRejectNonCompliantHumanManagerDraft() {
        UUID companyId = UUID.randomUUID();
        UUID botPcId = UUID.randomUUID();
        UUID exchangeId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();

        ListingRequest draft = ListingRequest.builder()
                .id(requestId)
                .companyId(companyId)
                .exchangeId(exchangeId)
                .symbol("DECAERO")
                .referencePrice(new BigDecimal("500.00"))
                .priceBandPercent(new BigDecimal("35.00"))
                .totalShares(100000)
                .status(ListingStatus.PENDING_INTERNAL_REVIEW)
                .build();
        draft.setCreatedAt(fixedNow.minusSeconds(30));

        CompanyRepresentativeAssignment botAssignment = CompanyRepresentativeAssignment.builder()
                .companyId(companyId)
                .userId(botPcId)
                .assignmentRole(CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT)
                .status(CompanyRepresentativeAssignmentStatus.ACTIVE)
                .build();

        User botPc = User.builder().id(botPcId).username("bot_ceo").bot(true).accountStatus(AccountStatus.ACTIVE).build();
        Exchange exchange = Exchange.builder().id(exchangeId).code("NSE").currency("INR").build();

        when(listingRequestRepository.findWithCapTableByStatusOrderByCreatedAtAsc(ListingStatus.PENDING_INTERNAL_REVIEW))
                .thenReturn(List.of(draft));
        when(assignmentRepository.findByCompanyIdAndStatusAndAssignmentRole(
                companyId,
                CompanyRepresentativeAssignmentStatus.ACTIVE,
                CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT
        )).thenReturn(Optional.of(botAssignment));
        when(authRepository.findById(botPcId)).thenReturn(Optional.of(botPc));
        when(exchangeRepository.findById(exchangeId)).thenReturn(Optional.of(exchange));
        when(assignmentRepository.findByCompanyIdAndStatus(companyId, CompanyRepresentativeAssignmentStatus.ACTIVE))
                .thenReturn(List.of(botAssignment));

        engine.processPendingInternalReviews();

        verify(listingService).rejectInternalListingRequest(eq(requestId), contains("20%"), eq(botPcId));
    }

    @Test
    void tradingBotsShouldSubscribeToOpenIpoOffers() {
        UUID offerId = UUID.randomUUID();
        UUID botUserId = UUID.randomUUID();

        IpoOffer openOffer = IpoOffer.builder()
                .id(offerId)
                .maxAllottees(3)
                .subscriptionStartAt(fixedNow.minusSeconds(60))
                .subscriptionEndAt(fixedNow.plusSeconds(300))
                .status(IpoOfferStatus.SUBSCRIPTION_OPEN)
                .build();

        BotProfile botProfile = BotProfile.builder().userId(botUserId).archetype(BotArchetype.RETAIL_NOISE).active(true).build();
        User botUser = User.builder().id(botUserId).username("retail_bot").role(Role.USER).accountStatus(AccountStatus.ACTIVE).bot(true).build();

        when(ipoOfferRepository.findByStatusOrderByCreatedAtAsc(IpoOfferStatus.SUBSCRIPTION_OPEN)).thenReturn(List.of(openOffer));
        when(botProfileRepository.findByArchetypeInAndActiveTrue(any())).thenReturn(List.of(botProfile));
        when(ipoSubscriptionRepository.findByIpoOfferIdOrderByCreatedAtAsc(offerId)).thenReturn(List.of());
        when(authRepository.findById(botUserId)).thenReturn(Optional.of(botUser));
        when(ipoSubscriptionRepository.existsByIpoOfferIdAndUserId(offerId, botUserId)).thenReturn(false);

        engine.processBotIpoSubscriptions();

        verify(ipoService).subscribeToIpo(offerId, botUserId);
    }
}