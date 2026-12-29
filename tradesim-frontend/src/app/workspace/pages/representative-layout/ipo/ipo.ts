import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe, SlicePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, of } from 'rxjs';

import { Card } from '../../../../shared/components/card/card';
import { Badge } from '../../../../shared/components/badge/badge';
import { Button } from '../../../../shared/components/button/button';
import { CustomInput } from '../../../../shared/components/input/input';
import { InputDirective } from '../../../../shared/directives/input';
import { Table, TableColumn, TableCellDirective, TableExpandedRowDirective } from '../../../../shared/components/table/table';
import { Dropdown, DropdownOption } from '../../../../shared/components/dropdown/dropdown';
import { SegmentedControl, SegmentOption } from '../../../../shared/components/segmented-control/segmented-control';
import { Skeleton } from '../../../../shared/components/loaders/skeleton/skeleton';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { HasUnsavedChanges } from '../../../../guards/unsaved-changes';

import { CompanyService } from '../../../../services/company/company-service';
import { StockService } from '../../../../services/stock/stock-service';
import { IpoService } from '../../../../services/ipo/ipo-service';
import { UserService } from '../../../../services/user/user-service';
import { NotificationService } from '../../../../services/notification/notification-service';

import { CompanyResponse } from '../../../../models/company';
import { Stock } from '../../../../models/stock';
import { IpoOfferResponse, IpoSubscriptionResponse } from '../../../../models/ipo';

@Component({
  selector: 'app-ipo',
  imports: [
    DatePipe,
    DecimalPipe,
    SlicePipe,
    FormsModule,
    ReactiveFormsModule,
    Card,
    Badge,
    Button,
    CustomInput,
    InputDirective,
    Table,
    TableCellDirective,
    TableExpandedRowDirective,
    Dropdown,
    SegmentedControl,
    Skeleton
  ],
  templateUrl: './ipo.html',
  styleUrl: './ipo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Ipo implements OnInit, HasUnsavedChanges {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router, { optional: true });
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly companyService = inject(CompanyService);
  private readonly stockService = inject(StockService);
  private readonly ipoService = inject(IpoService);
  private readonly userService = inject(UserService);
  private readonly notificationService = inject(NotificationService);

  readonly metricSkeletons = [0, 1, 2, 3, 4, 5];
  readonly isLoading = signal(true);
  readonly isSubscriptionsLoading = signal(false);
  readonly isApplying = signal(false);
  readonly isSubmitting = signal(false);

  readonly activeTab = signal<'OVERVIEW' | 'SUBSCRIPTIONS' | 'HISTORY'>('OVERVIEW');
  readonly tabOptions: SegmentOption<'OVERVIEW' | 'SUBSCRIPTIONS' | 'HISTORY'>[] = [
    { label: 'Overview', value: 'OVERVIEW' },
    { label: 'Subscriptions', value: 'SUBSCRIPTIONS' },
    { label: 'History', value: 'HISTORY' }
  ];

  readonly companyId = signal<string>('');
  readonly isPrimaryContact = signal(false);

  readonly company = signal<CompanyResponse | null>(null);
  readonly activeStocks = signal<Stock[]>([]);
  readonly ipoOffers = signal<IpoOfferResponse[]>([]);
  readonly subscriptions = signal<IpoSubscriptionResponse[]>([]);

  readonly ipoForm = this.fb.nonNullable.group({
    stockId: ['', Validators.required],
    issuePrice: [null as unknown as number, [Validators.required, Validators.min(0.01)]],
    sharesPerAllottee: [null as unknown as number, [Validators.required, Validators.min(1)]],
    maxAllottees: [null as unknown as number, [Validators.required, Validators.min(1)]],
    subscriptionStartAt: ['', Validators.required],
    subscriptionEndAt: ['', Validators.required]
  });

  readonly formValue = toSignal(this.ipoForm.valueChanges, { initialValue: this.ipoForm.value });

  readonly eligibleStocks = computed(() => {
    const offers = this.ipoOffers();
    return this.activeStocks().filter(stock =>
      stock.status === 'HALTED' &&
      !offers.some(offer =>
        offer.stockId === stock.id &&
        (offer.status === 'PENDING_APPROVAL' || offer.status === 'SUBSCRIPTION_OPEN' || offer.status === 'ALLOTTED')
      )
    );
  });

  readonly stockOptions = computed<DropdownOption<string>[]>(() =>
    this.eligibleStocks().map(stock => ({ label: stock.symbol, value: stock.id }))
  );

  readonly activeIpo = computed(() =>
    this.ipoOffers().find(offer => offer.status === 'PENDING_APPROVAL' || offer.status === 'SUBSCRIPTION_OPEN') ?? null
  );

  readonly historyIpos = computed(() =>
    this.ipoOffers().filter(offer => offer.status === 'REJECTED' || offer.status === 'ALLOTTED')
  );

  readonly totalSharesOffered = computed(() => {
    const value = this.formValue();
    const lotSize = Number(value.sharesPerAllottee) || 0;
    const maxAllottees = Number(value.maxAllottees) || 0;
    return lotSize * maxAllottees;
  });

  readonly subscriptionColumns = signal<TableColumn<IpoSubscriptionResponse>[]>([
    { key: 'user', header: 'Subscriber' },
    { key: 'symbol', header: 'IPO Symbol' },
    { key: 'lockedAmount', header: 'Locked Amount', align: 'right' },
    { key: 'status', header: 'Status' },
    { key: 'createdAt', header: 'Date', align: 'right' }
  ]);

  readonly historyColumns = signal<TableColumn<IpoOfferResponse>[]>([
    { key: 'symbol', header: 'Symbol' },
    { key: 'issuePrice', header: 'Price', align: 'right' },
    { key: 'totalSharesOffered', header: 'Offered', align: 'right' },
    { key: 'status', header: 'Status' },
    { key: 'rejectionReason', header: 'Notes' },
    { key: 'createdAt', header: 'Date' }
  ]);

  hasUnsavedChanges(): boolean {
    return this.isApplying() && !this.isSubmitting() && this.ipoForm.dirty;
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
      const tab = params['tab'] as 'OVERVIEW' | 'SUBSCRIPTIONS' | 'HISTORY';
      if (tab && ['OVERVIEW', 'SUBSCRIPTIONS', 'HISTORY'].includes(tab)) {
        this.isApplying.set(false);
        this.activeTab.set(tab);
      }
    });

    this.notificationService.notificationEvents$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(event => {
      if (event.type === 'IPO_REQUEST' && this.companyId()) {
        this.refreshOffersAndStocks();
      }
    });
  }

  onTabChange(tab: 'OVERVIEW' | 'SUBSCRIPTIONS' | 'HISTORY'): void {
    if (!tab) return;
    this.activeTab.set(tab);
    this.router?.navigate([], {
      relativeTo: this.route,
      queryParams: { tab },
      queryParamsHandling: 'merge',
      replaceUrl: true
    });
  }

  isSubscriptionWindowClosed(ipo: IpoOfferResponse): boolean {
    return ipo.status === 'SUBSCRIPTION_OPEN' && new Date(ipo.subscriptionEndAt).getTime() <= Date.now();
  }

  getActiveIpoTitle(ipo: IpoOfferResponse): string {
    if (ipo.status === 'PENDING_APPROVAL') {
      return 'Awaiting Approval';
    }
    return this.isSubscriptionWindowClosed(ipo) ? 'Window Closed — Awaiting Allotment' : 'Subscription Open';
  }

  private loadDashboardData(companyId: string): void {
    this.isLoading.set(true);

    forkJoin({
      company: this.companyService.getCompany(companyId),
      reps: this.companyService.getRepresentatives(companyId),
      profile: this.userService.getProfile(),
      stocks: this.stockService.getStocks(),
      offers: this.ipoService.getCompanyIpoOffers(companyId)
    }).subscribe({
      next: (data) => {
        this.company.set(data.company);

        const sortedOffers = [...data.offers].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        this.ipoOffers.set(sortedOffers);

        const myAssignment = data.reps.find(rep => rep.userId === data.profile.id && rep.status === 'ACTIVE');
        this.isPrimaryContact.set(myAssignment?.assignmentRole === 'PRIMARY_CONTACT');

        const companyStocks = data.stocks.filter(stock => stock.companyName === data.company.name);
        this.activeStocks.set(companyStocks);

        this.isLoading.set(false);
        this.checkAndLoadSubscriptions(sortedOffers);
      },
      error: () => this.isLoading.set(false)
    });
  }

  private checkAndLoadSubscriptions(offers: IpoOfferResponse[]): void {
    const relevantOffers = offers.filter(offer => offer.status !== 'PENDING_APPROVAL' && offer.status !== 'REJECTED');
    if (relevantOffers.length === 0) {
      this.subscriptions.set([]);
      this.isSubscriptionsLoading.set(false);
      return;
    }

    this.isSubscriptionsLoading.set(true);
    const requests = relevantOffers.map(offer =>
      this.ipoService.getSubscriptionsForOffer(offer.id).pipe(catchError(() => of([])))
    );

    forkJoin(requests).subscribe({
      next: (results) => {
        const allSubscriptions = results
          .flat()
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        this.subscriptions.set(allSubscriptions);
        this.isSubscriptionsLoading.set(false);
      },
      error: () => this.isSubscriptionsLoading.set(false)
    });
  }

  private refreshOffers(): void {
    this.ipoService.getCompanyIpoOffers(this.companyId()).subscribe(offers => {
      const sortedOffers = [...offers].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      this.ipoOffers.set(sortedOffers);
      this.checkAndLoadSubscriptions(sortedOffers);
    });
  }

  private refreshOffersAndStocks(): void {
    forkJoin({
      offers: this.ipoService.getCompanyIpoOffers(this.companyId()),
      stocks: this.stockService.getStocks()
    }).subscribe(({ offers, stocks }) => {
      const sortedOffers = [...offers].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      this.ipoOffers.set(sortedOffers);
      this.checkAndLoadSubscriptions(sortedOffers);

      const currentCompany = this.company();
      if (currentCompany) {
        this.activeStocks.set(stocks.filter(stock => stock.companyName === currentCompany.name));
      }
    });
  }

  copyId(id: string): void {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(id).then(() => {
        this.toast.success('Subscriber ID copied to clipboard');
      });
    }
  }

  submitApplication(): void {
    if (this.ipoForm.invalid) {
      this.ipoForm.markAllAsTouched();
      return;
    }

    const raw = this.ipoForm.getRawValue();
    const startDate = new Date(raw.subscriptionStartAt);
    const endDate = new Date(raw.subscriptionEndAt);

    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
      this.toast.danger('Subscription end time must be after start time.');
      return;
    }

    this.isSubmitting.set(true);

    const payload = {
      issuePrice: Number(raw.issuePrice),
      sharesPerAllottee: Number(raw.sharesPerAllottee),
      maxAllottees: Number(raw.maxAllottees),
      subscriptionStartAt: startDate.toISOString(),
      subscriptionEndAt: endDate.toISOString()
    };

    this.ipoService.submitIpoOffer(this.companyId(), raw.stockId, payload).subscribe({
      next: () => {
        this.toast.success('IPO configuration submitted successfully.');
        this.isSubmitting.set(false);
        this.isApplying.set(false);
        this.ipoForm.reset();
        this.refreshOffers();
      },
      error: () => this.isSubmitting.set(false)
    });
  }

  redraft(offer: IpoOfferResponse): void {
    const matchedStock = this.activeStocks().find(stock => stock.id === offer.stockId);
    if (!matchedStock || matchedStock.status !== 'HALTED') {
      this.toast.danger('The associated stock is no longer eligible for an IPO.');
      return;
    }

    const formatToLocalDatetime = (isoString: string) => {
      const date = new Date(isoString);
      return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    };

    this.ipoForm.patchValue({
      stockId: offer.stockId,
      issuePrice: offer.issuePrice,
      sharesPerAllottee: offer.sharesPerAllottee,
      maxAllottees: offer.maxAllottees,
      subscriptionStartAt: formatToLocalDatetime(offer.subscriptionStartAt),
      subscriptionEndAt: formatToLocalDatetime(offer.subscriptionEndAt)
    });

    this.ipoForm.markAsDirty();
    this.isApplying.set(true);
  }
}