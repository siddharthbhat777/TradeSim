import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { AbstractControl, FormArray, FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';

import { Card } from '../../../../shared/components/card/card';
import { Badge } from '../../../../shared/components/badge/badge';
import { Button } from '../../../../shared/components/button/button';
import { CustomInput } from '../../../../shared/components/input/input';
import { InputDirective } from '../../../../shared/directives/input';
import { Table, TableColumn, TableCellDirective } from '../../../../shared/components/table/table';
import { Dropdown, DropdownOption } from '../../../../shared/components/dropdown/dropdown';
import { SegmentedControl, SegmentOption } from '../../../../shared/components/segmented-control/segmented-control';
import { Skeleton } from '../../../../shared/components/loaders/skeleton/skeleton';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { DialogService } from '../../../../shared/components/dialog/dialog.service';
import { HasUnsavedChanges } from '../../../../guards/unsaved-changes';

import { CompanyService } from '../../../../services/company/company-service';
import { StockService } from '../../../../services/stock/stock-service';
import { ExchangeService } from '../../../../services/exchange/exchange-service';
import { ListingService } from '../../../../services/listing/listing-service';
import { UserService } from '../../../../services/user/user-service';
import { NotificationService } from '../../../../services/notification/notification-service';

import { CompanyResponse, CompanyRepresentativeAssignmentResponse } from '../../../../models/company';
import { Exchange } from '../../../../models/exchange';
import { Stock } from '../../../../models/stock';
import { CapTableEntryRequest, CreateListingRequest, ListingRequestResponse } from '../../../../models/listing';

export interface OverviewTimelineItem {
  type: 'STOCK' | 'REQUEST';
  id: string;
  symbol: string;
  time: number;
  stock?: Stock;
  request?: ListingRequestResponse;
}

@Component({
  selector: 'app-listing',
  imports: [
    DatePipe,
    FormsModule,
    ReactiveFormsModule,
    Card,
    Badge,
    Button,
    CustomInput,
    InputDirective,
    Table,
    TableCellDirective,
    Dropdown,
    SegmentedControl,
    Skeleton
  ],
  templateUrl: './listing.html',
  styleUrl: './listing.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Listing implements OnInit, HasUnsavedChanges {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router, { optional: true });
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(DialogService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly companyService = inject(CompanyService);
  private readonly stockService = inject(StockService);
  private readonly exchangeService = inject(ExchangeService);
  private readonly listingService = inject(ListingService);
  private readonly userService = inject(UserService);
  private readonly notificationService = inject(NotificationService);

  readonly isLoading = signal(true);
  readonly isApplying = signal(false);
  readonly isSubmitting = signal(false);
  readonly rejectingId = signal<string | null>(null);
  readonly rejectionReasonInput = signal('');

  readonly activeTab = signal<'OVERVIEW' | 'APPROVALS' | 'HISTORY'>('OVERVIEW');
  readonly tabOptions: SegmentOption<'OVERVIEW' | 'APPROVALS' | 'HISTORY'>[] = [
    { label: 'Overview', value: 'OVERVIEW' },
    { label: 'Internal Approvals', value: 'APPROVALS' },
    { label: 'History', value: 'HISTORY' }
  ];

  readonly sectors = signal<string[]>([]);

  readonly companyId = signal<string>('');
  readonly isPrimaryContact = signal(false);

  readonly company = signal<CompanyResponse | null>(null);
  readonly activeStocks = signal<Stock[]>([]);
  readonly exchanges = signal<Exchange[]>([]);
  readonly representatives = signal<CompanyRepresentativeAssignmentResponse[]>([]);
  readonly listingRequests = signal<ListingRequestResponse[]>([]);

  readonly listingForm = this.fb.nonNullable.group({
    symbol: ['', [Validators.required, Validators.maxLength(10), Validators.pattern(/^[A-Z0-9]+$/)]],
    exchangeId: ['', Validators.required],
    referencePrice: [null as unknown as number, [Validators.required, Validators.min(0.01)]],
    sector: ['', Validators.required],
    priceBandPercent: [10, [Validators.required, Validators.min(0.1), Validators.max(50)]],
    totalShares: [null as unknown as number, [Validators.required, Validators.min(1)]],
    capTable: this.fb.array<FormGroup>([])
  });

  readonly formValue = toSignal(this.listingForm.valueChanges, { initialValue: this.listingForm.value });

  readonly exchangeOptions = computed<DropdownOption<string>[]>(() =>
    this.exchanges().map(exchange => ({ label: exchange.name, value: exchange.id }))
  );

  readonly sectorOptions = computed<DropdownOption<string>[]>(() =>
    this.sectors().map(sector => ({ label: sector.replace(/_/g, ' '), value: sector }))
  );

  readonly activeRequests = computed(() =>
    this.listingRequests().filter(request => request.status !== 'REJECTED' && request.status !== 'APPROVED')
  );

  readonly pendingApprovals = computed(() =>
    this.listingRequests().filter(request => request.status === 'PENDING_INTERNAL_REVIEW')
  );

  readonly overviewTimeline = computed(() => {
    const stocks = this.activeStocks();
    const requests = this.activeRequests();
    const allRequests = this.listingRequests();

    const timeline: OverviewTimelineItem[] = [];

    stocks.forEach(stock => {
      const matchingRequest = allRequests.find(request => request.symbol === stock.symbol && request.status === 'APPROVED');
      const time = matchingRequest ? new Date(matchingRequest.createdAt).getTime() : Date.now();
      timeline.push({
        type: 'STOCK',
        id: `stock-${stock.id}`,
        symbol: stock.symbol,
        time,
        stock
      });
    });

    requests.forEach(request => {
      timeline.push({
        type: 'REQUEST',
        id: `req-${request.id}`,
        symbol: request.symbol,
        time: new Date(request.createdAt).getTime(),
        request
      });
    });

    return timeline.sort((a, b) => b.time - a.time);
  });

  readonly columns = signal<TableColumn<ListingRequestResponse>[]>([
    { key: 'symbol', header: 'Symbol' },
    { key: 'exchangeName', header: 'Exchange' },
    { key: 'totalShares', header: 'Total Shares' },
    { key: 'status', header: 'Status' },
    { key: 'createdAt', header: 'Date' },
    { key: 'actions', header: '', align: 'right' }
  ]);

  readonly historyColumns = signal<TableColumn<ListingRequestResponse>[]>([
    { key: 'symbol', header: 'Symbol' },
    { key: 'status', header: 'Status' },
    { key: 'rejectionReason', header: 'Notes' },
    { key: 'createdAt', header: 'Date' }
  ]);

  get capTableControls(): FormGroup[] {
    return (this.listingForm.controls.capTable as FormArray<FormGroup>).controls;
  }

  readonly capTableSum = computed(() => {
    const capTable = (this.formValue().capTable ?? []) as Partial<CapTableEntryRequest>[];
    return capTable.reduce((sum, entry) => sum + (Number(entry?.quantity) || 0), 0);
  });

  readonly remainingShares = computed(() => {
    const total = Number(this.formValue().totalShares) || 0;
    return Math.max(0, total - this.capTableSum());
  });

  constructor() {
    this.listingForm.controls.totalShares.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.revalidateCapTable());

    this.listingForm.controls.capTable.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.revalidateCapTable());
  }

  hasUnsavedChanges(): boolean {
    return this.isApplying() && !this.isSubmitting() && (this.listingForm.dirty || this.capTableControls.length > 0);
  }

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const id = params.get('companyId') || this.route.parent?.snapshot.paramMap.get('companyId');
      if (id && id !== this.companyId()) {
        this.companyId.set(id);
        this.loadDashboardData(id);
      }
    });

    this.route.queryParams.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const tab = params['tab'] as 'OVERVIEW' | 'APPROVALS' | 'HISTORY';
      if (tab && ['OVERVIEW', 'APPROVALS', 'HISTORY'].includes(tab)) {
        this.isApplying.set(false);
        this.activeTab.set(tab);
      }
    });

    this.notificationService.notificationEvents$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(event => {
      if (event.type === 'LISTING_REQUEST' && this.companyId()) {
        this.refreshRequestsAndStocks();
      }
    });
  }

  onTabChange(tab: 'OVERVIEW' | 'APPROVALS' | 'HISTORY'): void {
    if (!tab) return;
    this.activeTab.set(tab);
    this.router?.navigate([], {
      relativeTo: this.route,
      queryParams: { tab },
      queryParamsHandling: 'merge',
      replaceUrl: true
    });
  }

  private loadDashboardData(companyId: string): void {
    this.isLoading.set(true);

    forkJoin({
      company: this.companyService.getCompany(companyId),
      exchanges: this.exchangeService.getExchanges(),
      reps: this.companyService.getRepresentatives(companyId),
      profile: this.userService.getProfile(),
      requests: this.listingService.getCompanyRequests(companyId),
      stocks: this.stockService.getStocks(),
      sectors: this.stockService.getSectors()
    }).subscribe({
      next: (data) => {
        this.company.set(data.company);
        this.exchanges.set(data.exchanges);
        this.representatives.set(data.reps);
        this.sectors.set(data.sectors);

        const sortedRequests = [...data.requests].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        this.listingRequests.set(sortedRequests);

        const myAssignment = data.reps.find(rep => rep.userId === data.profile.id && rep.status === 'ACTIVE');
        this.isPrimaryContact.set(myAssignment?.assignmentRole === 'PRIMARY_CONTACT');

        const companyStocks = data.stocks.filter(stock => stock.companyName === data.company.name);
        this.activeStocks.set(companyStocks);

        this.isLoading.set(false);
      },
      error: () => this.isLoading.set(false)
    });
  }

  private refreshRequests(): void {
    this.listingService.getCompanyRequests(this.companyId()).subscribe(requests => {
      const sortedRequests = [...requests].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      this.listingRequests.set(sortedRequests);
    });
  }

  private refreshRequestsAndStocks(): void {
    forkJoin({
      requests: this.listingService.getCompanyRequests(this.companyId()),
      stocks: this.stockService.getStocks()
    }).subscribe(({ requests, stocks }) => {
      const sortedRequests = [...requests].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      this.listingRequests.set(sortedRequests);

      const currentCompany = this.company();
      if (currentCompany) {
        this.activeStocks.set(stocks.filter(stock => stock.companyName === currentCompany.name));
      }
    });
  }

  private revalidateCapTable(): void {
    this.capTableControls.forEach(group => {
      group.get('quantity')?.updateValueAndValidity({ emitEvent: false });
    });
  }

  private readonly capTableQuantityValidator = (control: AbstractControl) => {
    if (!this.listingForm) return null;
    const totalShares = Number(this.listingForm.controls.totalShares.value) || 0;

    const parentGroup = control.parent;
    if (!parentGroup) return null;

    const formArray = parentGroup.parent as FormArray | null;
    if (!formArray) return null;

    let otherSum = 0;
    for (const group of formArray.controls) {
      if (group !== parentGroup) {
        otherSum += Number(group.get('quantity')?.value) || 0;
      }
    }

    const maxAllowed = Math.max(0, totalShares - otherSum);
    return Number(control.value) > maxAllowed ? { maxExceeded: true } : null;
  };

  getAvailableRepresentatives(currentIndex: number): DropdownOption<string>[] {
    const capTable = (this.formValue().capTable ?? []) as Partial<CapTableEntryRequest>[];

    const selectedOtherUserIds = new Set(
      capTable
        .map((entry, index) => index !== currentIndex ? entry?.userId ?? null : null)
        .filter((id): id is string => Boolean(id))
    );

    return this.representatives()
      .filter(rep => rep.status === 'ACTIVE')
      .map(rep => {
        const isSelectedElsewhere = selectedOtherUserIds.has(rep.userId);
        const displayName = rep.fullName || rep.userId;
        return {
          label: isSelectedElsewhere ? `${displayName} (Already Selected)` : displayName,
          value: rep.userId,
          disabled: isSelectedElsewhere
        };
      });
  }

  addCapTableEntry(): void {
    this.listingForm.controls.capTable.push(this.fb.nonNullable.group({
      userId: ['', Validators.required],
      quantity: [null as unknown as number, [Validators.required, Validators.min(1), this.capTableQuantityValidator]]
    }));
  }

  removeCapTableEntry(index: number): void {
    this.listingForm.controls.capTable.removeAt(index);
  }

  submitApplication(): void {
    if (this.listingForm.invalid) {
      this.listingForm.markAllAsTouched();
      return;
    }

    const raw = this.listingForm.getRawValue();
    if (this.capTableSum() > Number(raw.totalShares)) {
      this.toast.danger('Cap table sum cannot exceed total shares.');
      return;
    }

    this.isSubmitting.set(true);

    const payload: CreateListingRequest = {
      symbol: raw.symbol.trim().toUpperCase(),
      exchangeId: raw.exchangeId,
      referencePrice: Number(raw.referencePrice),
      sector: raw.sector,
      priceBandPercent: Number(raw.priceBandPercent),
      totalShares: Number(raw.totalShares),
      capTable: (raw.capTable as CapTableEntryRequest[]).map(entry => ({
        userId: entry.userId,
        quantity: Number(entry.quantity)
      }))
    };

    this.listingService.submitListingRequest(this.companyId(), payload).subscribe({
      next: () => {
        this.toast.success('Listing application submitted successfully.');
        this.isSubmitting.set(false);
        this.isApplying.set(false);
        this.listingForm.reset({ priceBandPercent: 10 });
        this.listingForm.controls.capTable.clear();
        this.refreshRequests();
      },
      error: () => this.isSubmitting.set(false)
    });
  }

  approveRequest(requestId: string): void {
    this.dialog.open({
      title: 'Approve Listing Request',
      message: 'Are you sure you want to approve this listing request? It will be forwarded to the exchange for final approval.',
      primaryLabel: 'Approve',
      primaryVariant: 'primary',
      secondaryLabel: 'Cancel',
      onPrimary: () => {
        this.listingService.approveInternalRequest(requestId).subscribe(() => {
          this.toast.success('Listing request approved. Forwarded to exchange.');
          this.refreshRequests();
        });
      }
    });
  }

  initiateReject(requestId: string): void {
    this.rejectingId.set(requestId);
    this.rejectionReasonInput.set('');
  }

  cancelReject(): void {
    this.rejectingId.set(null);
  }

  confirmReject(requestId: string): void {
    const reason = this.rejectionReasonInput().trim();
    if (!reason) {
      this.toast.danger('Please provide a rejection reason.');
      return;
    }

    this.dialog.open({
      title: 'Reject Listing Request',
      message: `Are you sure you want to reject this request with the following reason: "${reason}"?`,
      primaryLabel: 'Reject',
      primaryVariant: 'danger',
      secondaryLabel: 'Cancel',
      onPrimary: () => {
        this.listingService.rejectInternalRequest(requestId, reason).subscribe(() => {
          this.toast.success('Listing request rejected.');
          this.rejectingId.set(null);
          this.refreshRequests();
        });
      }
    });
  }

  redraft(request: ListingRequestResponse): void {
    this.listingForm.patchValue({
      symbol: request.symbol,
      exchangeId: request.exchangeId,
      referencePrice: request.referencePrice,
      sector: request.sector,
      priceBandPercent: request.priceBandPercent,
      totalShares: request.totalShares
    });

    this.listingForm.controls.capTable.clear();
    (request.capTable ?? []).forEach(entry => {
      this.listingForm.controls.capTable.push(this.fb.nonNullable.group({
        userId: [entry.userId, Validators.required],
        quantity: [entry.quantity, [Validators.required, Validators.min(1), this.capTableQuantityValidator]]
      }));
    });

    this.listingForm.markAsDirty();
    this.isApplying.set(true);
  }
}