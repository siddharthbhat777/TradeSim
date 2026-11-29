package com.siddharth.tradesim_backend.company.service;

import com.siddharth.tradesim_backend.auth.repository.AuthRepository;
import com.siddharth.tradesim_backend.auth.enums.AccountStatus;
import com.siddharth.tradesim_backend.auth.enums.Role;
import com.siddharth.tradesim_backend.auth.model.User;
import com.siddharth.tradesim_backend.common.exceptions.BusinessException;
import com.siddharth.tradesim_backend.company.enums.CompanyRepresentativeAssignmentRole;
import com.siddharth.tradesim_backend.company.enums.CompanyRepresentativeAssignmentStatus;
import com.siddharth.tradesim_backend.company.model.Company;
import com.siddharth.tradesim_backend.company.model.CompanyRepresentativeAssignment;
import com.siddharth.tradesim_backend.company.model.dto.CompanyRepresentativeAssignmentResponse;
import com.siddharth.tradesim_backend.company.model.dto.PrimaryContactTransferResponse;
import com.siddharth.tradesim_backend.company.repository.CompanyRepository;
import com.siddharth.tradesim_backend.company.repository.CompanyRepresentativeAssignmentRepository;
import com.siddharth.tradesim_backend.notification.NotificationService;
import com.siddharth.tradesim_backend.notification.enums.NotificationType;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CompanyRepresentativeAssignmentServiceTest {

    @Mock
    private CompanyRepresentativeAssignmentRepository companyRepresentativeAssignmentRepository;

    @Mock
    private CompanyRepository companyRepository;

    @Mock
    private AuthRepository authRepository;

    @Mock
    private NotificationService notificationService;

    @InjectMocks
    private CompanyRepresentativeAssignmentService companyRepresentativeAssignmentService;

    @Test
    void shouldAssignFirstRepresentativeAsPrimaryContactWhenAdminActs() {
        UUID companyId = UUID.randomUUID();
        UUID representativeUserId = UUID.randomUUID();
        UUID adminUserId = UUID.randomUUID();

        Company company = Company.builder().id(companyId).name("Acme Corp").build();
        User admin = User.builder().id(adminUserId).role(Role.ADMIN).accountStatus(AccountStatus.ACTIVE).build();
        User representative = User.builder().id(representativeUserId).fullName("Rep Name").email("rep@test.com").role(Role.COMPANY_REPRESENTATIVE).accountStatus(AccountStatus.ACTIVE).build();

        when(companyRepository.findById(companyId)).thenReturn(Optional.of(company));
        when(authRepository.findById(adminUserId)).thenReturn(Optional.of(admin));
        when(authRepository.findById(representativeUserId)).thenReturn(Optional.of(representative));
        when(companyRepresentativeAssignmentRepository.findByCompanyIdAndUserId(companyId, representativeUserId)).thenReturn(Optional.empty());
        when(companyRepresentativeAssignmentRepository.findByCompanyIdAndStatusAndAssignmentRole(companyId, CompanyRepresentativeAssignmentStatus.ACTIVE, CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT)).thenReturn(Optional.empty());
        when(companyRepresentativeAssignmentRepository.save(any(CompanyRepresentativeAssignment.class))).thenAnswer(invocation -> {
            CompanyRepresentativeAssignment assignment = invocation.getArgument(0);
            assignment.setId(UUID.randomUUID());
            return assignment;
        });

        CompanyRepresentativeAssignmentResponse response = companyRepresentativeAssignmentService.assignRepresentative(companyId, representativeUserId, adminUserId);

        assertThat(response.assignedByUserId()).isEqualTo(adminUserId);
        assertThat(response.assignmentRole()).isEqualTo(CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT);
        assertThat(response.status()).isEqualTo(CompanyRepresentativeAssignmentStatus.ACTIVE);
        verify(notificationService).notifyUser(
                eq(representativeUserId),
                eq("You have been assigned to Acme Corp as Primary Contact."),
                anyString(),
                eq(NotificationType.COMPANY_UPDATE),
                eq("/app/representative/" + companyId + "/overview")
        );
    }

    @Test
    void shouldAssignAdditionalRepresentativeAsManagerWhenPrimaryContactExists() {
        UUID companyId = UUID.randomUUID();
        UUID primaryContactUserId = UUID.randomUUID();
        UUID representativeUserId = UUID.randomUUID();
        UUID adminUserId = UUID.randomUUID();

        Company company = Company.builder().id(companyId).name("Acme Corp").build();
        User admin = User.builder().id(adminUserId).role(Role.ADMIN).accountStatus(AccountStatus.ACTIVE).build();
        User representative = User.builder().id(representativeUserId).fullName("Rep Name").email("rep@test.com").role(Role.COMPANY_REPRESENTATIVE).accountStatus(AccountStatus.ACTIVE).build();

        CompanyRepresentativeAssignment primaryContact = CompanyRepresentativeAssignment.builder()
                .id(UUID.randomUUID())
                .companyId(companyId)
                .userId(primaryContactUserId)
                .assignedByUserId(adminUserId)
                .assignmentRole(CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT)
                .status(CompanyRepresentativeAssignmentStatus.ACTIVE)
                .build();

        when(companyRepository.findById(companyId)).thenReturn(Optional.of(company));
        when(authRepository.findById(adminUserId)).thenReturn(Optional.of(admin));
        when(authRepository.findById(representativeUserId)).thenReturn(Optional.of(representative));
        when(companyRepresentativeAssignmentRepository.findByCompanyIdAndUserId(companyId, representativeUserId)).thenReturn(Optional.empty());
        when(companyRepresentativeAssignmentRepository.findByCompanyIdAndStatusAndAssignmentRole(companyId, CompanyRepresentativeAssignmentStatus.ACTIVE, CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT)).thenReturn(Optional.of(primaryContact));
        when(companyRepresentativeAssignmentRepository.save(any(CompanyRepresentativeAssignment.class))).thenAnswer(invocation -> {
            CompanyRepresentativeAssignment assignment = invocation.getArgument(0);
            assignment.setId(UUID.randomUUID());
            return assignment;
        });

        CompanyRepresentativeAssignmentResponse response = companyRepresentativeAssignmentService.assignRepresentative(companyId, representativeUserId, adminUserId);

        assertThat(response.assignmentRole()).isEqualTo(CompanyRepresentativeAssignmentRole.MANAGER);
        verify(notificationService).notifyUser(
                eq(representativeUserId),
                eq("You have been assigned to Acme Corp as Manager."),
                anyString(),
                eq(NotificationType.COMPANY_UPDATE),
                eq("/app/representative/" + companyId + "/overview")
        );
    }

    @Test
    void shouldRejectManagerTryingToAssignRepresentative() {
        UUID companyId = UUID.randomUUID();
        UUID managerUserId = UUID.randomUUID();
        UUID targetRepresentativeUserId = UUID.randomUUID();

        Company company = Company.builder().id(companyId).name("Acme Corp").build();
        User managerUser = User.builder().id(managerUserId).role(Role.COMPANY_REPRESENTATIVE).accountStatus(AccountStatus.ACTIVE).build();
        User targetRepresentative = User.builder().id(targetRepresentativeUserId).fullName("Rep Name").email("rep@test.com").role(Role.COMPANY_REPRESENTATIVE).accountStatus(AccountStatus.ACTIVE).build();

        CompanyRepresentativeAssignment managerAssignment = CompanyRepresentativeAssignment.builder()
                .id(UUID.randomUUID())
                .companyId(companyId)
                .userId(managerUserId)
                .assignedByUserId(UUID.randomUUID())
                .assignmentRole(CompanyRepresentativeAssignmentRole.MANAGER)
                .status(CompanyRepresentativeAssignmentStatus.ACTIVE)
                .build();

        when(companyRepository.findById(companyId)).thenReturn(Optional.of(company));
        when(authRepository.findById(managerUserId)).thenReturn(Optional.of(managerUser));
        when(authRepository.findById(targetRepresentativeUserId)).thenReturn(Optional.of(targetRepresentative));
        when(companyRepresentativeAssignmentRepository.findByCompanyIdAndUserId(companyId, managerUserId)).thenReturn(Optional.of(managerAssignment));

        BusinessException exception = assertThrows(BusinessException.class, () -> companyRepresentativeAssignmentService.assignRepresentative(companyId, targetRepresentativeUserId, managerUserId));

        assertThat(exception.getMessage()).isEqualTo("Only admin or primary contact can manage company representatives");
        verify(companyRepresentativeAssignmentRepository, never()).save(any());
        verifyNoInteractions(notificationService);
    }

    @Test
    void shouldTransferPrimaryContact() {
        UUID companyId = UUID.randomUUID();
        UUID currentPrimaryContactUserId = UUID.randomUUID();
        UUID newPrimaryContactUserId = UUID.randomUUID();

        Company company = Company.builder().id(companyId).name("Acme Corp").build();
        User actingPrimaryContact = User.builder().id(currentPrimaryContactUserId).role(Role.COMPANY_REPRESENTATIVE).accountStatus(AccountStatus.ACTIVE).build();

        CompanyRepresentativeAssignment currentPrimaryContact = CompanyRepresentativeAssignment.builder()
                .id(UUID.randomUUID())
                .companyId(companyId)
                .userId(currentPrimaryContactUserId)
                .assignedByUserId(UUID.randomUUID())
                .assignmentRole(CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT)
                .status(CompanyRepresentativeAssignmentStatus.ACTIVE)
                .build();

        CompanyRepresentativeAssignment newPrimaryContact = CompanyRepresentativeAssignment.builder()
                .id(UUID.randomUUID())
                .companyId(companyId)
                .userId(newPrimaryContactUserId)
                .assignedByUserId(UUID.randomUUID())
                .assignmentRole(CompanyRepresentativeAssignmentRole.MANAGER)
                .status(CompanyRepresentativeAssignmentStatus.ACTIVE)
                .build();

        when(companyRepository.findById(companyId)).thenReturn(Optional.of(company));
        when(authRepository.findById(currentPrimaryContactUserId)).thenReturn(Optional.of(actingPrimaryContact));
        when(companyRepresentativeAssignmentRepository.findByCompanyIdAndUserId(companyId, currentPrimaryContactUserId)).thenReturn(Optional.of(currentPrimaryContact));
        when(companyRepresentativeAssignmentRepository.findByCompanyIdAndStatusAndAssignmentRole(companyId, CompanyRepresentativeAssignmentStatus.ACTIVE, CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT)).thenReturn(Optional.of(currentPrimaryContact));
        when(companyRepresentativeAssignmentRepository.findByCompanyIdAndUserId(companyId, newPrimaryContactUserId)).thenReturn(Optional.of(newPrimaryContact));
        when(companyRepresentativeAssignmentRepository.save(any(CompanyRepresentativeAssignment.class))).thenAnswer(invocation -> invocation.getArgument(0));

        PrimaryContactTransferResponse response = companyRepresentativeAssignmentService.transferPrimaryContact(companyId, newPrimaryContactUserId, currentPrimaryContactUserId);

        assertThat(response.previousPrimaryContactUserId()).isEqualTo(currentPrimaryContactUserId);
        assertThat(response.newPrimaryContactUserId()).isEqualTo(newPrimaryContactUserId);
        assertThat(currentPrimaryContact.getAssignmentRole()).isEqualTo(CompanyRepresentativeAssignmentRole.MANAGER);
        assertThat(newPrimaryContact.getAssignmentRole()).isEqualTo(CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT);
        verify(notificationService).notifyUser(
                eq(newPrimaryContactUserId),
                eq("You are now the Primary Contact for Acme Corp."),
                eq(companyId.toString()),
                eq(NotificationType.COMPANY_UPDATE),
                eq("/app/representative/" + companyId + "/team")
        );
        verify(notificationService, never()).notifyUser(eq(currentPrimaryContactUserId), anyString(), anyString(), any(), anyString());
    }

    @Test
    void shouldNotifyBothRepresentativesWhenAdminTransfersPrimaryContact() {
        UUID companyId = UUID.randomUUID();
        UUID adminUserId = UUID.randomUUID();
        UUID currentPrimaryContactUserId = UUID.randomUUID();
        UUID newPrimaryContactUserId = UUID.randomUUID();

        Company company = Company.builder().id(companyId).name("Acme Corp").build();
        User admin = User.builder().id(adminUserId).role(Role.ADMIN).accountStatus(AccountStatus.ACTIVE).build();

        CompanyRepresentativeAssignment currentPrimaryContact = CompanyRepresentativeAssignment.builder()
                .id(UUID.randomUUID())
                .companyId(companyId)
                .userId(currentPrimaryContactUserId)
                .assignedByUserId(adminUserId)
                .assignmentRole(CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT)
                .status(CompanyRepresentativeAssignmentStatus.ACTIVE)
                .build();

        CompanyRepresentativeAssignment newPrimaryContact = CompanyRepresentativeAssignment.builder()
                .id(UUID.randomUUID())
                .companyId(companyId)
                .userId(newPrimaryContactUserId)
                .assignedByUserId(adminUserId)
                .assignmentRole(CompanyRepresentativeAssignmentRole.MANAGER)
                .status(CompanyRepresentativeAssignmentStatus.ACTIVE)
                .build();

        when(companyRepository.findById(companyId)).thenReturn(Optional.of(company));
        when(authRepository.findById(adminUserId)).thenReturn(Optional.of(admin));
        when(companyRepresentativeAssignmentRepository.findByCompanyIdAndStatusAndAssignmentRole(companyId, CompanyRepresentativeAssignmentStatus.ACTIVE, CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT)).thenReturn(Optional.of(currentPrimaryContact));
        when(companyRepresentativeAssignmentRepository.findByCompanyIdAndUserId(companyId, newPrimaryContactUserId)).thenReturn(Optional.of(newPrimaryContact));
        when(companyRepresentativeAssignmentRepository.save(any(CompanyRepresentativeAssignment.class))).thenAnswer(invocation -> invocation.getArgument(0));

        companyRepresentativeAssignmentService.transferPrimaryContact(companyId, newPrimaryContactUserId, adminUserId);

        verify(notificationService).notifyUser(
                eq(newPrimaryContactUserId),
                contains("You are now the Primary Contact for Acme Corp."),
                eq(companyId.toString()),
                eq(NotificationType.COMPANY_UPDATE),
                eq("/app/representative/" + companyId + "/team")
        );
        verify(notificationService).notifyUser(
                eq(currentPrimaryContactUserId),
                eq("Your Primary Contact role for Acme Corp has been transferred."),
                eq(companyId.toString()),
                eq(NotificationType.COMPANY_UPDATE),
                eq("/app/representative/" + companyId + "/team")
        );
    }

    @Test
    void shouldRevokeManagerAndNotifyUser() {
        UUID companyId = UUID.randomUUID();
        UUID managerUserId = UUID.randomUUID();
        UUID adminUserId = UUID.randomUUID();
        UUID assignmentId = UUID.randomUUID();

        Company company = Company.builder().id(companyId).name("Acme Corp").build();
        User admin = User.builder().id(adminUserId).role(Role.ADMIN).accountStatus(AccountStatus.ACTIVE).build();
        User managerUser = User.builder().id(managerUserId).fullName("Manager").email("mgr@test.com").role(Role.COMPANY_REPRESENTATIVE).accountStatus(AccountStatus.ACTIVE).build();

        CompanyRepresentativeAssignment managerAssignment = CompanyRepresentativeAssignment.builder()
                .id(assignmentId)
                .companyId(companyId)
                .userId(managerUserId)
                .assignedByUserId(adminUserId)
                .assignmentRole(CompanyRepresentativeAssignmentRole.MANAGER)
                .status(CompanyRepresentativeAssignmentStatus.ACTIVE)
                .build();

        when(companyRepository.findById(companyId)).thenReturn(Optional.of(company));
        when(authRepository.findById(adminUserId)).thenReturn(Optional.of(admin));
        when(authRepository.findById(managerUserId)).thenReturn(Optional.of(managerUser));
        when(companyRepresentativeAssignmentRepository.findByCompanyIdAndUserId(companyId, managerUserId)).thenReturn(Optional.of(managerAssignment));
        when(companyRepresentativeAssignmentRepository.save(any(CompanyRepresentativeAssignment.class))).thenAnswer(invocation -> invocation.getArgument(0));

        CompanyRepresentativeAssignmentResponse response = companyRepresentativeAssignmentService.revokeRepresentative(companyId, managerUserId, adminUserId);

        assertThat(response.status()).isEqualTo(CompanyRepresentativeAssignmentStatus.REVOKED);
        verify(notificationService).notifyUser(
                eq(managerUserId),
                eq("Your representative access for Acme Corp has been revoked."),
                eq(assignmentId.toString()),
                eq(NotificationType.COMPANY_UPDATE),
                eq("/app/portfolio")
        );
    }

    @Test
    void shouldRejectRevokingCurrentPrimaryContactWithoutTransfer() {
        UUID companyId = UUID.randomUUID();
        UUID primaryContactUserId = UUID.randomUUID();
        UUID adminUserId = UUID.randomUUID();

        Company company = Company.builder().id(companyId).name("Acme Corp").build();
        User admin = User.builder().id(adminUserId).role(Role.ADMIN).accountStatus(AccountStatus.ACTIVE).build();
        User primaryContactUser = User.builder().id(primaryContactUserId).role(Role.COMPANY_REPRESENTATIVE).accountStatus(AccountStatus.ACTIVE).build();

        CompanyRepresentativeAssignment primaryContactAssignment = CompanyRepresentativeAssignment.builder()
                .id(UUID.randomUUID())
                .companyId(companyId)
                .userId(primaryContactUserId)
                .assignedByUserId(adminUserId)
                .assignmentRole(CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT)
                .status(CompanyRepresentativeAssignmentStatus.ACTIVE)
                .build();

        when(companyRepository.findById(companyId)).thenReturn(Optional.of(company));
        when(authRepository.findById(adminUserId)).thenReturn(Optional.of(admin));
        when(authRepository.findById(primaryContactUserId)).thenReturn(Optional.of(primaryContactUser));
        when(companyRepresentativeAssignmentRepository.findByCompanyIdAndUserId(companyId, primaryContactUserId)).thenReturn(Optional.of(primaryContactAssignment));

        BusinessException exception = assertThrows(BusinessException.class, () -> companyRepresentativeAssignmentService.revokeRepresentative(companyId, primaryContactUserId, adminUserId));

        assertThat(exception.getMessage()).isEqualTo("Transfer primary contact before revoking the current primary contact");
        verifyNoInteractions(notificationService);
    }

    @Test
    void shouldAllowPrimaryContactWhenIssuanceRequiresPrimaryContact() {
        UUID companyId = UUID.randomUUID();
        UUID primaryContactUserId = UUID.randomUUID();

        User primaryContactUser = User.builder()
                .id(primaryContactUserId)
                .role(Role.COMPANY_REPRESENTATIVE)
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        CompanyRepresentativeAssignment primaryContactAssignment = CompanyRepresentativeAssignment.builder()
                .companyId(companyId)
                .userId(primaryContactUserId)
                .assignmentRole(CompanyRepresentativeAssignmentRole.PRIMARY_CONTACT)
                .status(CompanyRepresentativeAssignmentStatus.ACTIVE)
                .build();

        when(authRepository.findById(primaryContactUserId)).thenReturn(Optional.of(primaryContactUser));
        when(companyRepresentativeAssignmentRepository.findByCompanyIdAndUserId(companyId, primaryContactUserId)).thenReturn(Optional.of(primaryContactAssignment));

        companyRepresentativeAssignmentService.assertPrimaryContactAssignment(companyId, primaryContactUserId);
    }

    @Test
    void shouldRejectManagerWhenIssuanceRequiresPrimaryContact() {
        UUID companyId = UUID.randomUUID();
        UUID managerUserId = UUID.randomUUID();

        User managerUser = User.builder()
                .id(managerUserId)
                .role(Role.COMPANY_REPRESENTATIVE)
                .accountStatus(AccountStatus.ACTIVE)
                .build();

        CompanyRepresentativeAssignment managerAssignment = CompanyRepresentativeAssignment.builder()
                .companyId(companyId)
                .userId(managerUserId)
                .assignmentRole(CompanyRepresentativeAssignmentRole.MANAGER)
                .status(CompanyRepresentativeAssignmentStatus.ACTIVE)
                .build();

        when(authRepository.findById(managerUserId)).thenReturn(Optional.of(managerUser));
        when(companyRepresentativeAssignmentRepository.findByCompanyIdAndUserId(companyId, managerUserId)).thenReturn(Optional.of(managerAssignment));

        BusinessException exception = assertThrows(BusinessException.class, () -> companyRepresentativeAssignmentService.assertPrimaryContactAssignment(companyId, managerUserId));

        assertThat(exception.getMessage()).isEqualTo("Only an active primary contact can perform this company action");
    }
}