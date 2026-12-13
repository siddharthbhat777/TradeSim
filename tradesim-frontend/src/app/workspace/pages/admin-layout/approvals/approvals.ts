import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, PLATFORM_ID, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { SegmentedControl, SegmentOption } from '../../../../shared/components/segmented-control/segmented-control';
import { ListingApprovals } from './listing-approvals/listing-approvals';
import { IpoApprovals } from './ipo-approvals/ipo-approvals';
import { WalletApprovals } from './wallet-approvals/wallet-approvals';
import { ListingService } from '../../../../services/listing/listing-service';
import { IpoService } from '../../../../services/ipo/ipo-service';
import { WalletService } from '../../../../services/wallet/wallet-service';
import { UserService } from '../../../../services/user/user-service';
import { DataSyncService } from '../../../../services/data-sync/data-sync-service';
import { ListingRequestResponse } from '../../../../models/listing';
import { IpoOfferResponse } from '../../../../models/ipo';
import { Wallet } from '../../../../models/wallet';
import { UserListResponse } from '../../../../models/user';

export type ApprovalTab = 'Listing' | 'IPO' | 'Wallet';

@Component({
  selector: 'app-approvals',
  imports: [
    ReactiveFormsModule,
    SegmentedControl,
    ListingApprovals,
    IpoApprovals,
    WalletApprovals
  ],
  templateUrl: './approvals.html',
  styleUrl: './approvals.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Approvals implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router, { optional: true });
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  private readonly listingService = inject(ListingService);
  private readonly ipoService = inject(IpoService);
  private readonly walletService = inject(WalletService);
  private readonly userService = inject(UserService);
  private readonly dataSyncService = inject(DataSyncService);

  readonly isMobile = signal(false);

  readonly listings = signal<ListingRequestResponse[]>([]);
  readonly iposPending = signal<IpoOfferResponse[]>([]);
  readonly iposReady = signal<IpoOfferResponse[]>([]);
  readonly wallets = signal<Wallet[]>([]);
  readonly users = signal<UserListResponse[]>([]);
  readonly isLoading = signal(true);

  readonly tabControl = new FormControl<ApprovalTab>('Listing', { nonNullable: true });

  readonly tabOptions = computed<SegmentOption<ApprovalTab>[]>(() => {
    const lCount = this.listings().length;
    const iCount = this.iposPending().length + this.iposReady().length;
    const wCount = this.wallets().length;

    if (this.isMobile()) {
      return [
        { label: 'Listing', value: 'Listing', badgeCount: lCount },
        { label: 'IPO', value: 'IPO', badgeCount: iCount },
        { label: 'Wallet', value: 'Wallet', badgeCount: wCount }
      ];
    }
    return [
      { label: 'Listing Requests', value: 'Listing', badgeCount: lCount },
      { label: 'IPO Offers', value: 'IPO', badgeCount: iCount },
      { label: 'Wallet Upgrades', value: 'Wallet', badgeCount: wCount }
    ];
  });

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      const mql = window.matchMedia('(max-width: 768px)');
      this.isMobile.set(mql.matches);
      const listener = (e: MediaQueryListEvent) => this.isMobile.set(e.matches);
      mql.addEventListener('change', listener);
      this.destroyRef.onDestroy(() => mql.removeEventListener('change', listener));
    }
  }

  ngOnInit(): void {
    this.route.queryParams.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const type = params['type'] as ApprovalTab;
      if (type && ['Listing', 'IPO', 'Wallet'].includes(type) && this.tabControl.value !== type) {
        this.tabControl.setValue(type, { emitEvent: false });
        if (type === 'IPO') {
          this.refreshReadyIpos();
        }
      }
    });

    this.tabControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(tab => {
      if (tab === 'IPO') {
        this.refreshReadyIpos();
      }
      const currentParam = this.route.snapshot?.queryParamMap?.get('type');
      const hasSubTab = Boolean(this.route.snapshot?.queryParamMap?.get('subTab'));
      if (currentParam !== tab || (tab !== 'IPO' && hasSubTab)) {
        this.router?.navigate([], {
          relativeTo: this.route,
          queryParams: {
            type: tab,
            ...(tab !== 'IPO' ? { subTab: null } : {})
          },
          queryParamsHandling: 'merge',
          replaceUrl: true
        });
      }
    });

    this.loadData(true);

    this.dataSyncService.syncEvents$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(event => {
      if (['WALLET_UPDATE', 'LISTING_UPDATE', 'IPO_UPDATE', 'VISIBILITY_UPDATE'].includes(event.type as string)) {
        this.loadData(false);
      }
    });
  }

  refreshReadyIpos(): void {
    this.ipoService.getReadyIpos().subscribe(readyIpos => {
      const sorted = [...readyIpos].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      this.iposReady.set(sorted);
    });
  }

  private loadData(showLoader: boolean): void {
    if (showLoader) {
      this.isLoading.set(true);
    }
    forkJoin({
      listings: this.listingService.getPendingExchangeRequests(),
      pendingIpos: this.ipoService.getPendingIpos(),
      readyIpos: this.ipoService.getReadyIpos(),
      wallets: this.walletService.getPendingMultiCurrencyRequests(),
      users: this.userService.getAllUsers()
    }).subscribe({
      next: ({ listings, pendingIpos, readyIpos, wallets, users }) => {
        this.listings.set([...listings].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
        this.iposPending.set([...pendingIpos].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
        this.iposReady.set([...readyIpos].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
        this.wallets.set([...wallets].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
        this.users.set(users);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
      }
    });
  }

  onListingProcessed(id: string): void {
    this.listings.update(arr => arr.filter(i => i.id !== id));
  }

  onIpoProcessed(id: string): void {
    this.iposPending.update(arr => arr.filter(i => i.id !== id));
  }

  onIpoFinalized(id: string): void {
    this.iposReady.update(arr => arr.filter(i => i.id !== id));
  }

  onWalletProcessed(id: string): void {
    this.wallets.update(arr => arr.filter(i => i.id !== id));
  }
}