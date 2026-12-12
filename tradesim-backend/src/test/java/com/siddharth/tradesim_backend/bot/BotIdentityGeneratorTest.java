package com.siddharth.tradesim_backend.bot;

import com.siddharth.tradesim_backend.auth.repository.AuthRepository;
import com.siddharth.tradesim_backend.bot.model.dto.CatalogCompanyTemplate;
import com.siddharth.tradesim_backend.bot.model.dto.GeneratedBotPerson;
import com.siddharth.tradesim_backend.bot.service.BotIdentityGenerator;
import com.siddharth.tradesim_backend.company.repository.CompanyRepository;
import com.siddharth.tradesim_backend.stock.StockRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import tools.jackson.databind.ObjectMapper;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class BotIdentityGeneratorTest {

    @Mock
    private AuthRepository authRepository;

    @Mock
    private CompanyRepository companyRepository;

    @Mock
    private StockRepository stockRepository;

    private BotIdentityGenerator generator;

    @BeforeEach
    void setUp() {
        generator = new BotIdentityGenerator(authRepository, companyRepository, stockRepository, new ObjectMapper());
    }

    @Test
    void shouldLoadCuratedBotCompanyCatalog() {
        List<CatalogCompanyTemplate> catalog = generator.loadCatalog();

        assertThat(catalog).hasSizeGreaterThanOrEqualTo(20);
        assertThat(catalog).allSatisfy(item -> {
            assertThat(item.symbol()).hasSizeLessThanOrEqualTo(10);
            assertThat(item.maxReferencePrice()).isGreaterThan(item.minReferencePrice());
        });
    }

    @Test
    void shouldGenerateRealisticUniquePersonForRegion() {
        when(authRepository.existsByUsername(anyString())).thenReturn(false);
        when(authRepository.existsByEmail(anyString())).thenReturn(false);

        GeneratedBotPerson indianBot = generator.generatePerson("IN");
        GeneratedBotPerson usBot = generator.generatePerson("US");

        assertThat(indianBot.countryCode()).isEqualTo("IN");
        assertThat(indianBot.baseCurrency()).isEqualTo("INR");
        assertThat(indianBot.email()).endsWith("@agents.tradesim.bot");

        assertThat(usBot.countryCode()).isEqualTo("US");
        assertThat(usBot.baseCurrency()).isEqualTo("USD");
        assertThat(usBot.email()).endsWith("@agents.tradesim.bot");
    }

    @Test
    void shouldReturnAvailableStartupFromCatalog() {
        when(companyRepository.existsByCode(anyString())).thenReturn(false);
        when(companyRepository.existsByName(anyString())).thenReturn(false);

        CatalogCompanyTemplate startup = generator.nextAvailableStartup("IN");

        assertThat(startup.country()).isEqualTo("IN");
        assertThat(startup.exchangeCode()).isEqualTo("NSE");
    }

    @Test
    void shouldDeriveUniqueTickerWhenPreferredAlreadyTaken() {
        when(stockRepository.existsBySymbol("VLRB")).thenReturn(true);
        when(stockRepository.existsBySymbol("VERO")).thenReturn(false);

        String ticker = generator.deriveUniqueTicker("Veloce Robotics Inc", "VLRB");

        assertThat(ticker).isEqualTo("VERO");
    }
}