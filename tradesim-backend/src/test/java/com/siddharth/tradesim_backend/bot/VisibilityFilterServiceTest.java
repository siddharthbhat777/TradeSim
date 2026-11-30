package com.siddharth.tradesim_backend.bot;

import com.siddharth.tradesim_backend.auth.model.User;
import com.siddharth.tradesim_backend.auth.repository.AuthRepository;
import com.siddharth.tradesim_backend.bot.enums.VisibilityMode;
import com.siddharth.tradesim_backend.bot.model.BotSimulationConfig;
import com.siddharth.tradesim_backend.bot.repository.BotSimulationConfigRepository;
import com.siddharth.tradesim_backend.bot.service.VisibilityFilterService;
import com.siddharth.tradesim_backend.company.enums.CompanyRepresentativeAssignmentStatus;
import com.siddharth.tradesim_backend.company.model.CompanyRepresentativeAssignment;
import com.siddharth.tradesim_backend.company.repository.CompanyRepresentativeAssignmentRepository;
import com.siddharth.tradesim_backend.stock.model.Stock;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class VisibilityFilterServiceTest {

    @Mock
    private BotSimulationConfigRepository configRepository;

    @Mock
    private AuthRepository authRepository;

    @Mock
    private CompanyRepresentativeAssignmentRepository assignmentRepository;

    private VisibilityFilterService service;

    @BeforeEach
    void setUp() {
        service = new VisibilityFilterService(configRepository, authRepository, assignmentRepository);
    }

    @Test
    void shouldShowEveryoneInAllMode() {
        mockMode(VisibilityMode.ALL);
        User human = User.builder().id(UUID.randomUUID()).bot(false).build();
        User bot = User.builder().id(UUID.randomUUID()).bot(true).build();

        assertThat(service.isUserVisible(human)).isTrue();
        assertThat(service.isUserVisible(bot)).isTrue();
    }

    @Test
    void shouldFilterUsersByHumansOnlyAndBotsOnly() {
        User human = User.builder().id(UUID.randomUUID()).bot(false).build();
        User bot = User.builder().id(UUID.randomUUID()).bot(true).build();

        mockMode(VisibilityMode.HUMANS_ONLY);
        assertThat(service.isUserVisible(human)).isTrue();
        assertThat(service.isUserVisible(bot)).isFalse();

        mockMode(VisibilityMode.BOTS_ONLY);
        assertThat(service.isUserVisible(human)).isFalse();
        assertThat(service.isUserVisible(bot)).isTrue();
    }

    @Test
    void shouldKeepInvadedBotCompanyVisibleInBothHumansOnlyAndBotsOnlyModes() {
        UUID companyId = UUID.randomUUID();
        UUID humanId = UUID.randomUUID();
        UUID botId = UUID.randomUUID();

        CompanyRepresentativeAssignment humanAssign = CompanyRepresentativeAssignment.builder()
                .companyId(companyId).userId(humanId).status(CompanyRepresentativeAssignmentStatus.ACTIVE).build();
        CompanyRepresentativeAssignment botAssign = CompanyRepresentativeAssignment.builder()
                .companyId(companyId).userId(botId).status(CompanyRepresentativeAssignmentStatus.ACTIVE).build();

        when(assignmentRepository.findByCompanyIdAndStatus(companyId, CompanyRepresentativeAssignmentStatus.ACTIVE))
                .thenReturn(List.of(humanAssign, botAssign));
        when(authRepository.findAllById(List.of(humanId, botId)))
                .thenReturn(List.of(
                        User.builder().id(humanId).bot(false).build(),
                        User.builder().id(botId).bot(true).build()
                ));

        mockMode(VisibilityMode.HUMANS_ONLY);
        assertThat(service.isCompanyVisible(companyId)).isTrue();

        mockMode(VisibilityMode.BOTS_ONLY);
        assertThat(service.isCompanyVisible(companyId)).isTrue();
    }

    @Test
    void shouldHidePureBotCompanyInHumansOnlyMode() {
        UUID companyId = UUID.randomUUID();
        UUID botId = UUID.randomUUID();

        CompanyRepresentativeAssignment botAssign = CompanyRepresentativeAssignment.builder()
                .companyId(companyId).userId(botId).status(CompanyRepresentativeAssignmentStatus.ACTIVE).build();

        when(assignmentRepository.findByCompanyIdAndStatus(companyId, CompanyRepresentativeAssignmentStatus.ACTIVE))
                .thenReturn(List.of(botAssign));
        when(authRepository.findAllById(List.of(botId)))
                .thenReturn(List.of(User.builder().id(botId).bot(true).build()));

        mockMode(VisibilityMode.HUMANS_ONLY);
        assertThat(service.isCompanyVisible(companyId)).isFalse();

        mockMode(VisibilityMode.BOTS_ONLY);
        assertThat(service.isCompanyVisible(companyId)).isTrue();
    }

    @Test
    void shouldKeepFlagshipStocksVisibleAcrossAllModes() {
        UUID flagshipCompanyId = UUID.randomUUID();
        Stock flagship = Stock.builder().id(UUID.randomUUID()).companyId(flagshipCompanyId).symbol("AAPL").build();

        when(assignmentRepository.findByCompanyIdAndStatus(flagshipCompanyId, CompanyRepresentativeAssignmentStatus.ACTIVE))
                .thenReturn(List.of());

        mockMode(VisibilityMode.HUMANS_ONLY);
        assertThat(service.isStockVisible(flagship)).isTrue();
        assertThat(service.isCompanyVisible(flagshipCompanyId)).isTrue();

        mockMode(VisibilityMode.BOTS_ONLY);
        assertThat(service.isStockVisible(flagship)).isTrue();
        assertThat(service.isCompanyVisible(flagshipCompanyId)).isFalse();
    }

    private void mockMode(VisibilityMode mode) {
        when(configRepository.findByConfigKey(BotSimulationConfig.DEFAULT_KEY))
                .thenReturn(Optional.of(BotSimulationConfig.builder().visibilityMode(mode).build()));
    }
}