import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { DecimalPipe, SlicePipe } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, of } from 'rxjs';

import { Card } from '../../../../shared/components/card/card';
import { Table, TableColumn, TableCellDirective } from '../../../../shared/components/table/table';
import { Badge } from '../../../../shared/components/badge/badge';
import { Button } from '../../../../shared/components/button/button';
import { Modal } from '../../../../shared/components/modal/modal';
import { Skeleton } from '../../../../shared/components/loaders/skeleton/skeleton';
import { CustomInput } from '../../../../shared/components/input/input';
import { InputDirective } from '../../../../shared/directives/input';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { DialogService } from '../../../../shared/components/dialog/dialog.service';
import { CompanyService } from '../../../../services/company/company-service';
import { UserService } from '../../../../services/user/user-service';
import { StockService } from '../../../../services/stock/stock-service';
import { PositionService } from '../../../../services/position/position-service';
import { NotificationService } from '../../../../services/notification/notification-service';
import { Dropdown, DropdownOption } from '../../../../shared/components/dropdown/dropdown';

import { CompanyResponse, CompanyRepresentativeAssignmentResponse, EligibleRepresentativeResponse } from '../../../../models/company';
import { UserProfile } from '../../../../models/user';
import { Stock } from '../../../../models/stock';
import { PositionResponse } from '../../../../models/position';

export interface UserDropdownOption extends DropdownOption<string> {
  email: string;
  statusText: string;
  isEligible: boolean;
  hasRole: boolean;
}

@Component({
  selector: 'app-team',
  imports: [
    DecimalPipe,
    SlicePipe,
    ReactiveFormsModule,
    Card,
    Table,
    TableCellDirective,
    Badge,
    Button,
    Modal,
    Skeleton,
    CustomInput,
    InputDirective,
    Dropdown
  ],
  templateUrl: './team.html',
  styleUrl: './team.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Team implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(DialogService);
  private readonly companyService = inject(CompanyService);
  private readonly userService = inject(UserService);
  private readonly stockService = inject(StockService);
  private readonly positionService = inject(PositionService);
  private readonly notificationService = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly isLoading = signal(true);
  readonly isProcessing = signal(false);
  readonly showAddModal = signal(false);
  readonly searchQuery = signal('');

  readonly companyId = signal<string>('');
  readonly company = signal<CompanyResponse | null>(null);
  readonly representatives = signal<CompanyRepresentativeAssignmentResponse[]>([]);
  readonly currentUserProfile = signal<UserProfile | null>(null);
  readonly eligibleUsers = signal<EligibleRepresentativeResponse[]>([]);
  readonly stocks = signal<Stock[]>([]);
  readonly positions = signal<PositionResponse[]>([]);

  readonly myAssignment = computed(() => {
    const profile = this.currentUserProfile();
    if (!profile) return null;
    return this.representatives().find(rep => rep.userId === profile.id && rep.status === 'ACTIVE') ?? null;
  });

  readonly isPrimaryContact = computed(() => this.myAssignment()?.assignmentRole === 'PRIMARY_CONTACT');

  readonly myRoleLabel = computed(() => {
    const assignment = this.myAssignment();
    if (!assignment) return 'Unassigned';
    return assignment.assignmentRole === 'PRIMARY_CONTACT' ? 'Primary Contact' : 'Manager';
  });

  readonly myRoleDescription = computed(() => {
    if (this.isPrimaryContact()) {
      return 'Approve listings, draft IPOs & manage team';
    }
    if (this.myAssignment()) {
      return 'Draft listing applications & view operations';
    }
    return 'No active company permissions';
  });

  readonly companyStock = computed(() => {
    const comp = this.company();
    if (!comp) return null;
    return this.stocks().find(
      stock => stock.symbol === comp.code || stock.companyName === comp.name
    ) ?? null;
  });

  readonly myCompanyPosition = computed(() => {
    const stock = this.companyStock();
    if (!stock) return null;
    return this.positions().find(pos => pos.stockId === stock.id || pos.symbol === stock.symbol) ?? null;
  });

  readonly myCompanyShares = computed(() => {
    if (!this.companyStock()) return null;
    return this.myCompanyPosition()?.quantity ?? 0;
  });

  readonly myLockedShares = computed(() => this.myCompanyPosition()?.lockedQuantity ?? 0);

  readonly activeRepsCount = computed(() =>
    this.representatives().filter(rep => rep.status === 'ACTIVE').length
  );

  readonly displayedRepresentatives = computed(() => {
    const currentUserId = this.currentUserProfile()?.id;
    const query = this.searchQuery().toLowerCase().trim();

    let list = this.representatives();
    if (query) {
      list = list.filter(rep =>
        (rep.fullName && rep.fullName.toLowerCase().includes(query)) ||
        (rep.email && rep.email.toLowerCase().includes(query)) ||
        rep.userId.toLowerCase().includes(query) ||
        rep.assignmentRole.toLowerCase().replace(/_/g, ' ').includes(query) ||
        rep.status.toLowerCase().includes(query)
      );
    }

    return [...list].sort((a, b) => {
      const aIsSelf = a.userId === currentUserId;
      const bIsSelf = b.userId === currentUserId;
      if (aIsSelf && !bIsSelf) return -1;
      if (!aIsSelf && bIsSelf) return 1;

      if (a.assignmentRole === 'PRIMARY_CONTACT' && b.assignmentRole !== 'PRIMARY_CONTACT') return -1;
      if (a.assignmentRole !== 'PRIMARY_CONTACT' && b.assignmentRole === 'PRIMARY_CONTACT') return 1;

      if (a.status === 'ACTIVE' && b.status !== 'ACTIVE') return -1;
      if (a.status !== 'ACTIVE' && b.status === 'ACTIVE') return 1;

      return (a.fullName || '').localeCompare(b.fullName || '');
    });
  });

  readonly availableUsersOptions = computed<UserDropdownOption[]>(() => {
    const activeRepIds = new Set(
      this.representatives()
        .filter(rep => rep.status === 'ACTIVE')
        .map(rep => rep.userId)
    );

    const mappedOptions = this.eligibleUsers().map(user => {
      const isAlreadyAssigned = activeRepIds.has(user.id);
      const isActive = user.accountStatus === 'ACTIVE';
      const isEligible = isActive && !isAlreadyAssigned;

      let statusText = 'Eligible';
      if (isAlreadyAssigned) {
        statusText = 'Already Assigned';
      } else if (!isActive) {
        statusText = 'Account Inactive';
      }

      return {
        label: `${user.fullName} (@${user.username})`,
        value: user.id,
        disabled: !isEligible,
        searchText: `${user.fullName} ${user.username} ${user.email} ${user.id}`,
        email: user.email,
        statusText,
        isEligible,
        hasRole: true
      };
    });

    return mappedOptions.sort((a, b) => {
      if (a.isEligible && !b.isEligible) return -1;
      if (!a.isEligible && b.isEligible) return 1;
      return a.label.localeCompare(b.label);
    });
  });

  readonly columns = signal<TableColumn<CompanyRepresentativeAssignmentResponse>[]>([
    { key: 'user', header: 'Representative' },
    { key: 'userId', header: 'User ID' },
    { key: 'assignmentRole', header: 'Role' },
    { key: 'status', header: 'Status' },
    { key: 'actions', header: '', align: 'right', width: '280px' }
  ]);

  readonly addRepForm = this.fb.nonNullable.group({
    userId: ['', [Validators.required]]
  });

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const id = params.get('companyId') || this.route.parent?.snapshot.paramMap.get('companyId');
      if (id && id !== this.companyId()) {
        this.companyId.set(id);
        this.loadTeamData(true);
      }
    });

    this.notificationService.notificationEvents$.pipe(
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(event => {
      if (
        (event.type === 'COMPANY_UPDATE' && event.actionUrl !== '/app/portfolio') ||
        event.type === 'CAP_TABLE_ALLOCATION' ||
        event.type === 'LISTING_REQUEST'
      ) {
        if (this.companyId()) {
          this.loadTeamData(false);
        }
      }
    });
  }

  loadTeamData(showLoader = true): void {
    if (showLoader) {
      this.isLoading.set(true);
    }
    forkJoin({
      profile: this.userService.getProfile(),
      company: this.companyService.getCompany(this.companyId()).pipe(catchError(() => of(null))),
      reps: this.companyService.getRepresentatives(this.companyId()),
      eligibleUsers: this.companyService.getEligibleRepresentatives(),
      stocks: this.stockService.getStocks().pipe(catchError(() => of([]))),
      positions: this.positionService.getPositions().pipe(catchError(() => of([])))
    }).subscribe({
      next: (data) => {
        this.currentUserProfile.set(data.profile);
        this.company.set(data.company);
        this.representatives.set(data.reps);
        this.eligibleUsers.set(data.eligibleUsers);
        this.stocks.set(data.stocks);
        this.positions.set(data.positions);
        this.isLoading.set(false);
      },
      error: () => this.isLoading.set(false)
    });
  }

  isCurrentUser(userId: string): boolean {
    return this.currentUserProfile()?.id === userId;
  }

  updateSearch(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.searchQuery.set(input.value);
  }

  openAddModal(): void {
    this.addRepForm.reset();
    this.showAddModal.set(true);
  }

  closeAddModal(): void {
    this.showAddModal.set(false);
    this.addRepForm.reset();
  }

  submitAddRep(): void {
    if (this.addRepForm.invalid) {
      this.addRepForm.markAllAsTouched();
      return;
    }

    this.isProcessing.set(true);
    this.companyService.assignRepresentative(this.companyId(), this.addRepForm.controls.userId.value).subscribe({
      next: () => {
        this.isProcessing.set(false);
        this.closeAddModal();
        this.toast.success('Representative added successfully.');
        this.loadTeamData(false);
      },
      error: () => this.isProcessing.set(false)
    });
  }

  confirmRevoke(targetUserId: string, name: string): void {
    this.dialog.open({
      title: 'Revoke Access',
      message: `Are you sure you want to revoke dashboard access for ${name}? They will no longer be able to view or manage company data.`,
      primaryLabel: 'Revoke Access',
      primaryVariant: 'danger',
      secondaryLabel: 'Cancel',
      onPrimary: () => {
        this.isProcessing.set(true);
        this.companyService.revokeRepresentative(this.companyId(), targetUserId).subscribe({
          next: () => {
            this.isProcessing.set(false);
            this.toast.success('Access revoked successfully.');
            this.loadTeamData(false);
          },
          error: () => this.isProcessing.set(false)
        });
      }
    });
  }

  confirmTransfer(targetUserId: string, name: string): void {
    this.dialog.open({
      title: 'Transfer Primary Contact',
      message: `Are you sure you want to transfer the Primary Contact role to ${name}? You will be demoted to a standard Manager and lose administrative capabilities.`,
      primaryLabel: 'Transfer Role',
      primaryVariant: 'warning',
      secondaryLabel: 'Cancel',
      isBlocking: true,
      onPrimary: () => {
        this.isProcessing.set(true);
        this.companyService.transferPrimaryContact(this.companyId(), targetUserId).subscribe({
          next: () => {
            this.isProcessing.set(false);
            this.toast.success('Primary Contact role transferred successfully.');
            this.loadTeamData(false);
          },
          error: () => this.isProcessing.set(false)
        });
      }
    });
  }

  copyId(id: string): void {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(id).then(() => {
        this.toast.success('User ID copied to clipboard');
      });
    }
  }
}