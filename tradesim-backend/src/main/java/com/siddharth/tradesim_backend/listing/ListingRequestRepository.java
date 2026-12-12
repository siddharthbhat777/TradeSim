package com.siddharth.tradesim_backend.listing;

import com.siddharth.tradesim_backend.listing.enums.ListingStatus;
import com.siddharth.tradesim_backend.listing.model.ListingRequest;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface ListingRequestRepository extends JpaRepository<ListingRequest, UUID> {
    boolean existsBySymbolAndStatusIn(String symbol, List<ListingStatus> statuses);
    List<ListingRequest> findByStatusOrderByCreatedAtAsc(ListingStatus status);
    List<ListingRequest> findByStatusOrderByCreatedAtDesc(ListingStatus status);
    @EntityGraph(attributePaths = "capTable")
    List<ListingRequest> findWithCapTableByStatusOrderByCreatedAtAsc(ListingStatus status);
    List<ListingRequest> findByCompanyIdAndStatusOrderByCreatedAtAsc(UUID companyId, ListingStatus status);
    List<ListingRequest> findByCompanyIdAndStatusOrderByCreatedAtDesc(UUID companyId, ListingStatus status);
    List<ListingRequest> findByCompanyIdOrderByCreatedAtDesc(UUID companyId);
}