package com.siddharth.tradesim_backend.auth.repository;

import com.siddharth.tradesim_backend.auth.enums.AccountStatus;
import com.siddharth.tradesim_backend.auth.enums.Role;
import com.siddharth.tradesim_backend.auth.model.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface AuthRepository extends JpaRepository<User, UUID> {
    boolean existsByEmail(String email);

    boolean existsByUsername(String username);

    Optional<User> findByUsername(String username);

    @Query("""
            SELECT u FROM User u
            WHERE u.username = :input OR u.email = :input
            """)
    Optional<User> findByUsernameOrEmail(@Param("input") String input);

    List<User> findByAccountStatus(AccountStatus status);

    List<User> findByRole(Role role);

    List<User> findByBotTrueAndAccountStatus(AccountStatus status);

    long countByBotTrue();

    @Query("""
            SELECT u FROM User u
            WHERE u.accountStatus = com.siddharth.tradesim_backend.auth.enums.AccountStatus.ACTIVE
              AND u.bot = false
              AND u.role <> com.siddharth.tradesim_backend.auth.enums.Role.ADMIN
              AND LOWER(u.email) LIKE '%@demo.tradesim.app'
            ORDER BY u.role ASC, u.username ASC
            """)
    List<User> findActiveDemoAccounts();
}