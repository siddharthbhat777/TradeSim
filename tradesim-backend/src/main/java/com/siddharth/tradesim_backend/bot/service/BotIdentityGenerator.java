package com.siddharth.tradesim_backend.bot.service;

import com.siddharth.tradesim_backend.auth.repository.AuthRepository;
import com.siddharth.tradesim_backend.bot.model.dto.CatalogCompanyTemplate;
import com.siddharth.tradesim_backend.bot.model.dto.GeneratedBotPerson;
import com.siddharth.tradesim_backend.company.repository.CompanyRepository;
import com.siddharth.tradesim_backend.stock.StockRepository;
import com.siddharth.tradesim_backend.stock.enums.Sector;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.datafaker.Faker;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

import java.io.InputStream;
import java.math.BigDecimal;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.concurrent.ThreadLocalRandom;

@Slf4j
@Service
@RequiredArgsConstructor
public class BotIdentityGenerator {
    private static final String CATALOG_PATH = "data/bot-companies.json";
    private static final List<String> INDIAN_BANKS = List.of("HDFC Bank", "ICICI Bank", "State Bank of India", "Axis Bank", "Kotak Mahindra Bank");
    private static final List<String> US_BANKS = List.of("JPMorgan Chase", "Bank of America", "Citibank", "Wells Fargo", "Goldman Sachs Bank");

    private final AuthRepository authRepository;
    private final CompanyRepository companyRepository;
    private final StockRepository stockRepository;
    private final ObjectMapper objectMapper;

    private final Faker indianFaker = new Faker(Locale.of("en", "IN"));
    private final Faker usFaker = new Faker(Locale.US);

    private volatile List<CatalogCompanyTemplate> cachedCatalog;

    public List<CatalogCompanyTemplate> loadCatalog() {
        if (cachedCatalog != null) {
            return cachedCatalog;
        }
        synchronized (this) {
            if (cachedCatalog != null) {
                return cachedCatalog;
            }
            try (InputStream is = new ClassPathResource(CATALOG_PATH).getInputStream()) {
                List<CatalogCompanyTemplate> loaded = objectMapper.readValue(is, new TypeReference<>() {});
                cachedCatalog = Collections.unmodifiableList(loaded);
            } catch (Exception e) {
                log.warn("Failed to load bot company catalog: {}", e.getMessage());
                cachedCatalog = List.of();
            }
        }
        return cachedCatalog;
    }

    public GeneratedBotPerson generatePerson(String countryCode) {
        boolean isIndia = !"US".equalsIgnoreCase(countryCode);
        Faker faker = isIndia ? indianFaker : usFaker;
        String resolvedCountry = isIndia ? "IN" : "US";
        String baseCurrency = isIndia ? "INR" : "USD";
        List<String> banks = isIndia ? INDIAN_BANKS : US_BANKS;

        String firstName = cleanNamePart(faker.name().firstName(), isIndia ? "Aarav" : "Alex");
        String lastName = cleanNamePart(faker.name().lastName(), isIndia ? "Sharma" : "Morgan");
        String fullName = (firstName + " " + lastName).trim();

        String baseHandle = (firstName + "_" + lastName)
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9_]", "");
        if (baseHandle.length() < 4) {
            baseHandle = "trader_" + ThreadLocalRandom.current().nextInt(1000, 9999);
        }

        String username = ensureUniqueUsername(baseHandle);
        String email = ensureUniqueEmail(username);
        String bank = banks.get(ThreadLocalRandom.current().nextInt(banks.size()));

        return new GeneratedBotPerson(fullName, username, email, bank, resolvedCountry, baseCurrency);
    }

    public CatalogCompanyTemplate nextAvailableStartup(String preferredCountryCode) {
        Optional<CatalogCompanyTemplate> fromCatalog = loadCatalog().stream()
                .filter(item -> preferredCountryCode == null || item.country().equalsIgnoreCase(preferredCountryCode))
                .filter(item -> !companyRepository.existsByCode(item.code()) && !companyRepository.existsByName(item.name()))
                .findFirst();

        return fromCatalog.orElseGet(() -> generateFallbackCompany(preferredCountryCode != null ? preferredCountryCode : "IN"));
    }

    public String deriveUniqueTicker(String companyName, String preferredCode) {
        if (preferredCode != null && !preferredCode.isBlank()) {
            String candidate = preferredCode.trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", "");
            if (candidate.length() > 8) {
                candidate = candidate.substring(0, 8);
            }
            if (candidate.length() >= 3 && !stockRepository.existsBySymbol(candidate)) {
                return candidate;
            }
        }

        String stem = getStem(companyName);
        String candidate = stem;
        int suffix = 1;
        while (stockRepository.existsBySymbol(candidate)) {
            candidate = stem.substring(0, Math.min(5, stem.length())) + suffix;
            suffix++;
        }
        return candidate;
    }

    private static String getStem(String companyName) {
        StringBuilder base = new StringBuilder();
        for (String token : companyName.toUpperCase(Locale.ROOT).split("\\s+")) {
            String clean = token.replaceAll("[^A-Z]", "");
            if (!clean.isEmpty() && !List.of("INC", "LTD", "CORP", "PLC", "LLC", "GROUP", "THE", "AND").contains(clean)) {
                base.append(clean, 0, Math.min(2, clean.length()));
            }
            if (base.length() >= 6) {
                break;
            }
        }

        return base.length() >= 3 ? base.substring(0, Math.min(6, base.length())) : "TRDS";
    }

    private CatalogCompanyTemplate generateFallbackCompany(String countryCode) {
        boolean isIndia = !"US".equalsIgnoreCase(countryCode);
        Faker faker = isIndia ? indianFaker : usFaker;
        Sector[] sectors = Sector.values();
        Sector sector = sectors[ThreadLocalRandom.current().nextInt(sectors.length)];

        String rawName = faker.company().name().replaceAll("[^a-zA-Z0-9\\s]", "").trim();
        String suffix = isIndia ? " Ltd" : " Inc";
        String companyName = (rawName.length() > 45 ? rawName.substring(0, 45).trim() : rawName) + suffix;
        while (companyRepository.existsByName(companyName)) {
            companyName = rawName + " " + ThreadLocalRandom.current().nextInt(10, 99) + suffix;
        }

        String ticker = deriveUniqueTicker(companyName, null);
        while (companyRepository.existsByCode(ticker)) {
            ticker = deriveUniqueTicker(companyName + ThreadLocalRandom.current().nextInt(10, 99), null);
        }

        BigDecimal minPrice = isIndia ? BigDecimal.valueOf(180) : BigDecimal.valueOf(25);
        BigDecimal maxPrice = isIndia ? BigDecimal.valueOf(950) : BigDecimal.valueOf(160);

        return new CatalogCompanyTemplate(
                companyName,
                ticker,
                ticker,
                isIndia ? "IN" : "US",
                isIndia ? "NSE" : "NASDAQ",
                sector,
                minPrice,
                maxPrice,
                1000000
        );
    }

    private String ensureUniqueUsername(String base) {
        String candidate = base;
        int attempt = 1;
        while (authRepository.existsByUsername(candidate)) {
            candidate = base + "_" + (100 + attempt);
            attempt++;
        }
        return candidate;
    }

    private String ensureUniqueEmail(String username) {
        String candidate = username + "@agents.tradesim.bot";
        int attempt = 1;
        while (authRepository.existsByEmail(candidate)) {
            candidate = username + attempt + "@agents.tradesim.bot";
            attempt++;
        }
        return candidate;
    }

    private String cleanNamePart(String raw, String fallback) {
        if (raw == null) {
            return fallback;
        }
        String cleaned = raw.replaceAll("[^a-zA-Z]", "").trim();
        return cleaned.isEmpty() ? fallback : cleaned;
    }
}