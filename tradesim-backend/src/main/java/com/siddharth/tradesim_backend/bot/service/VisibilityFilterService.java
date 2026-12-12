package com.siddharth.tradesim_backend.bot.service;

import com.siddharth.tradesim_backend.auth.model.User;
import com.siddharth.tradesim_backend.auth.repository.AuthRepository;
import com.siddharth.tradesim_backend.bot.enums.VisibilityMode;
import com.siddharth.tradesim_backend.bot.model.BotSimulationConfig;
import com.siddharth.tradesim_backend.bot.repository.BotSimulationConfigRepository;
import com.siddharth.tradesim_backend.company.enums.CompanyRepresentativeAssignmentStatus;
import com.siddharth.tradesim_backend.company.model.CompanyRepresentativeAssignment;
import com.siddharth.tradesim_backend.company.repository.CompanyRepresentativeAssignmentRepository;
import com.siddharth.tradesim_backend.ipo.model.IpoOffer;
import com.siddharth.tradesim_backend.listing.model.ListingCapTableEntry;
import com.siddharth.tradesim_backend.listing.model.ListingRequest;
import com.siddharth.tradesim_backend.stock.model.Stock;
import com.siddharth.tradesim_backend.wallet.model.Wallet;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class VisibilityFilterService {
    private final BotSimulationConfigRepository configRepository;
    private final AuthRepository authRepository;
    private final CompanyRepresentativeAssignmentRepository assignmentRepository;

    @Transactional(readOnly = true)
    public VisibilityMode getCurrentMode() {
        return configRepository.findByConfigKey(BotSimulationConfig.DEFAULT_KEY)
                .map(BotSimulationConfig::getVisibilityMode)
                .orElse(VisibilityMode.ALL);
    }

    @Transactional(readOnly = true)
    public boolean isUserVisible(User user) {
        if (user == null) {
            return false;
        }
        return matchesMode(getCurrentMode(), user.isBot());
    }

    @Transactional(readOnly = true)
    public boolean isUserVisible(UUID userId) {
        VisibilityMode mode = getCurrentMode();
        if (mode == VisibilityMode.ALL) {
            return true;
        }
        if (userId == null) {
            return false;
        }
        return authRepository.findById(userId)
                .map(user -> matchesMode(mode, user.isBot()))
                .orElse(false);
    }

    @Transactional(readOnly = true)
    public boolean isCompanyVisible(UUID companyId) {
        VisibilityMode mode = getCurrentMode();
        if (mode == VisibilityMode.ALL) {
            return true;
        }
        return isCompanyVisibleForMode(companyId, mode, false);
    }

    @Transactional(readOnly = true)
    public boolean isStockVisible(Stock stock) {
        if (stock == null) {
            return false;
        }
        VisibilityMode mode = getCurrentMode();
        if (mode == VisibilityMode.ALL) {
            return true;
        }
        return isCompanyVisibleForMode(stock.getCompanyId(), mode, true);
    }

    @Transactional(readOnly = true)
    public boolean isListingVisible(ListingRequest listing) {
        if (listing == null) {
            return false;
        }
        VisibilityMode mode = getCurrentMode();
        if (mode == VisibilityMode.ALL) {
            return true;
        }
        if (isCompanyVisibleForMode(listing.getCompanyId(), mode, false)) {
            return true;
        }
        if (listing.getSubmittedByUserId() != null && isUserVisibleForMode(listing.getSubmittedByUserId(), mode)) {
            return true;
        }
        if (listing.getCapTable() != null) {
            for (ListingCapTableEntry entry : listing.getCapTable()) {
                if (isUserVisibleForMode(entry.getUserId(), mode)) {
                    return true;
                }
            }
        }
        return false;
    }

    @Transactional(readOnly = true)
    public boolean isIpoOfferVisible(IpoOffer offer) {
        if (offer == null) {
            return false;
        }
        VisibilityMode mode = getCurrentMode();
        if (mode == VisibilityMode.ALL) {
            return true;
        }
        return isCompanyVisibleForMode(offer.getCompanyId(), mode, false)
                || isUserVisibleForMode(offer.getSubmittedByUserId(), mode);
    }

    @Transactional(readOnly = true)
    public boolean isWalletVisible(Wallet wallet) {
        if (wallet == null) {
            return false;
        }
        return isUserVisible(wallet.getUserId());
    }

    private boolean isCompanyVisibleForMode(UUID companyId, VisibilityMode mode, boolean includeUnassignedInBotMode) {
        if (companyId == null) {
            return false;
        }

        List<CompanyRepresentativeAssignment> activeReps = assignmentRepository
                .findByCompanyIdAndStatus(companyId, CompanyRepresentativeAssignmentStatus.ACTIVE);

        if (activeReps.isEmpty()) {
            return mode == VisibilityMode.HUMANS_ONLY || includeUnassignedInBotMode;
        }

        List<UUID> repUserIds = activeReps.stream()
                .map(CompanyRepresentativeAssignment::getUserId)
                .toList();

        List<User> repUsers = authRepository.findAllById(repUserIds);
        boolean hasHuman = repUsers.stream().anyMatch(u -> !u.isBot());
        boolean hasBot = repUsers.stream().anyMatch(User::isBot);

        return switch (mode) {
            case ALL -> true;
            case HUMANS_ONLY -> hasHuman;
            case BOTS_ONLY -> hasBot;
        };
    }

    private boolean isUserVisibleForMode(UUID userId, VisibilityMode mode) {
        if (userId == null) {
            return false;
        }
        return authRepository.findById(userId)
                .map(user -> matchesMode(mode, user.isBot()))
                .orElse(false);
    }

    private boolean matchesMode(VisibilityMode mode, boolean isBot) {
        return switch (mode) {
            case ALL -> true;
            case HUMANS_ONLY -> !isBot;
            case BOTS_ONLY -> isBot;
        };
    }
}