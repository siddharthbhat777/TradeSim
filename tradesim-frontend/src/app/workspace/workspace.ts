import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, OnDestroy, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs/operators';
import { Logo } from '../shared/components/logo/logo';
import { Tooltip } from '../shared/components/tooltip/tooltip';
import { Drawer } from '../shared/components/drawer/drawer';
import { SegmentedControl, SegmentOption } from '../shared/components/segmented-control/segmented-control';
import { Dropdown, DropdownOption } from '../shared/components/dropdown/dropdown';
import { Skeleton } from '../shared/components/loaders/skeleton/skeleton';
import { AuthService } from '../services/auth/auth-service';
import { DialogService } from '../shared/components/dialog/dialog.service';
import { CompanyService } from '../services/company/company-service';
import { UserService } from '../services/user/user-service';
import { DataSyncService } from '../services/data-sync/data-sync-service';
import { NotificationService } from '../services/notification/notification-service';
import { MarketDataService } from '../services/market-data/market-data-service';
import { TimeAgoPipe } from '../shared/pipes/time-ago-pipe';
import { Role } from '../constants/auth';
import { CompanyResponse } from '../models/company';
import { UserProfile } from '../models/user';
import { AppNotification } from '../models/notification';

export interface NavItem {
  label: string;
  route: string;
  icon: string;
}

const USER_MENU: NavItem[] = [
  { label: 'Portfolio', route: 'portfolio', icon: 'pie-chart' },
  { label: 'Market', route: 'market', icon: 'line-chart' },
  { label: 'Order', route: 'order', icon: 'shopping-cart' },
  { label: 'IPO Center', route: 'ipo', icon: 'landmark' },
  { label: 'Wallet', route: 'wallet', icon: 'wallet' }
];

const ADMIN_MENU: NavItem[] = [
  { label: 'Dashboard', route: 'admin/dashboard', icon: 'grid' },
  { label: 'Approvals', route: 'admin/approvals', icon: 'check-square' },
  { label: 'Market Ops', route: 'admin/market', icon: 'activity' },
  { label: 'Companies', route: 'admin/companies', icon: 'building' },
  { label: 'Users', route: 'admin/users', icon: 'users' }
];

@Component({
  selector: 'app-workspace',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    FormsModule,
    Logo,
    Tooltip,
    Drawer,
    SegmentedControl,
    Dropdown,
    Skeleton,
    TimeAgoPipe,
    NgTemplateOutlet
  ],
  templateUrl: './workspace.html',
  styleUrl: './workspace.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Workspace implements OnInit, OnDestroy {
  private readonly authService = inject(AuthService);
  private readonly userService = inject(UserService);
  private readonly dialogService = inject(DialogService);
  private readonly companyService = inject(CompanyService);
  private readonly dataSyncService = inject(DataSyncService);
  private readonly notificationService = inject(NotificationService);
  private readonly marketDataService = inject(MarketDataService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly navSkeletonItems = [0, 1, 2, 3];
  readonly isCollapsed = signal(false);
  readonly isMobileMenuOpen = signal(false);
  readonly isNotificationMenuOpen = signal(false);
  readonly currentContext = signal<'personal' | 'company'>('personal');

  readonly userProfile = signal<UserProfile | null>(null);
  readonly companies = signal<CompanyResponse[]>([]);
  readonly selectedCompanyId = signal<string | null>(null);
  private readonly companiesLoaded = signal(false);

  readonly notifications = this.notificationService.notifications;
  readonly unreadCount = this.notificationService.unreadCount;

  readonly isCompanyRepresentative = computed(() => this.authService.currentUser()?.role === Role.companyRepresentative);
  readonly isLoadingCompanies = computed(() => this.isCompanyRepresentative() && !this.companiesLoaded());

  readonly contextOptions = computed<SegmentOption<string>[]>(() => [
    { label: 'Personal', value: 'personal' },
    { label: 'Company', value: 'company', disabled: this.companiesLoaded() && this.companies().length === 0 }
  ]);

  readonly companyOptions = computed<DropdownOption<string>[]>(() => {
    const profile = this.userProfile();
    return this.companies().map(company => ({
      label: company.primaryContactId === profile?.id ? `${company.name} (PC)` : company.name,
      value: company.id
    }));
  });

  readonly menuItems = computed(() => {
    const role = this.authService.currentUser()?.role;

    if (role === Role.admin) {
      return ADMIN_MENU;
    }

    if (role === Role.companyRepresentative && this.currentContext() === 'company') {
      const companyId = this.selectedCompanyId();
      if (!companyId) return [];

      return [
        { label: 'Overview', route: `representative/${companyId}/overview`, icon: 'grid' },
        { label: 'Listing', route: `representative/${companyId}/listing`, icon: 'building' },
        { label: 'IPO', route: `representative/${companyId}/ipo`, icon: 'landmark' },
        { label: 'Team', route: `representative/${companyId}/team`, icon: 'users' }
      ];
    }

    return USER_MENU;
  });

  constructor() {
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(() => {
      this.syncStateWithUrl();
    });
  }

  ngOnInit(): void {
    if (this.authService.isLoggedIn()) {
      this.syncStateWithUrl();
      this.marketDataService.connect();

      if (this.isCompanyRepresentative()) {
        this.refreshAssignedCompanies();
      }

      this.userService.getProfile().subscribe(profile => {
        this.userProfile.set(profile);
        if (!this.isCompanyRepresentative()) {
          this.syncStateWithUrl();
        }

        if (profile.role === Role.admin) {
          this.dataSyncService.connect();
        } else {
          this.notificationService.connect();
          this.notificationService.fetchHistory().subscribe();
        }
      });

      this.notificationService.notificationEvents$.pipe(
        takeUntilDestroyed(this.destroyRef)
      ).subscribe(event => {
        if (event.type === 'ROLE_CHANGE') {
          this.handleRoleChange();
        } else if (event.type === 'COMPANY_UPDATE' && this.isCompanyRepresentative()) {
          this.refreshAssignedCompanies();
        }
      });
    }
  }

  ngOnDestroy(): void {
    this.dataSyncService.disconnect();
    this.notificationService.disconnect();
    this.marketDataService.disconnect();
  }

  private handleRoleChange(): void {
    this.authService.refreshSession().subscribe({
      next: () => {
        this.userService.getProfile().subscribe(profile => {
          this.userProfile.set(profile);
          if (profile.role === Role.companyRepresentative) {
            this.refreshAssignedCompanies();
          } else {
            this.companies.set([]);
            this.companiesLoaded.set(true);
            this.selectedCompanyId.set(null);
            localStorage.removeItem('tradesim_last_company_id');
            this.currentContext.set('personal');
            if (this.router.url.includes('/representative')) {
              this.router.navigate(['/app/portfolio'], { replaceUrl: true });
            }
          }
        });
      }
    });
  }

  private refreshAssignedCompanies(): void {
    this.companyService.getAssignedCompanies().subscribe({
      next: (companies) => {
        this.companies.set(companies);
        this.companiesLoaded.set(true);

        const isInCompanyRoute = this.router.url.includes('/representative');
        const currentId = this.selectedCompanyId() || this.extractCompanyIdFromUrl();

        if (companies.length === 0) {
          this.selectedCompanyId.set(null);
          localStorage.removeItem('tradesim_last_company_id');
          this.currentContext.set('personal');
          if (isInCompanyRoute) {
            this.router.navigate(['/app/portfolio'], { replaceUrl: true });
          }
          return;
        }

        if (currentId && !companies.some(company => company.id === currentId)) {
          const fallbackId = companies[0].id;
          this.selectedCompanyId.set(fallbackId);
          localStorage.setItem('tradesim_last_company_id', fallbackId);
          if (isInCompanyRoute) {
            this.router.navigate(['/app/representative', fallbackId, 'overview'], { replaceUrl: true });
          }
          return;
        }

        this.syncStateWithUrl();
      },
      error: () => {
        this.companiesLoaded.set(true);
      }
    });
  }

  private syncStateWithUrl(): void {
    const url = this.router.url;

    if (url.includes('/representative')) {
      if (this.companiesLoaded() && this.companies().length === 0) {
        this.selectedCompanyId.set(null);
        this.currentContext.set('personal');
        this.router.navigate(['/app/portfolio'], { replaceUrl: true });
        return;
      }

      this.currentContext.set('company');

      if (this.companies().length > 0) {
        const idFromUrl = this.extractCompanyIdFromUrl();
        let targetId = idFromUrl;

        if (!targetId || !this.companies().some(company => company.id === targetId)) {
          targetId = localStorage.getItem('tradesim_last_company_id');
        }

        if (!targetId || !this.companies().some(company => company.id === targetId)) {
          targetId = this.companies()[0].id;
        }

        this.selectedCompanyId.set(targetId);
        localStorage.setItem('tradesim_last_company_id', targetId);

        if (!idFromUrl || idFromUrl !== targetId) {
          this.router.navigate(['/app/representative', targetId, 'overview'], { replaceUrl: true });
        }
      }
    } else {
      this.currentContext.set('personal');
    }
  }

  private extractCompanyIdFromUrl(): string | null {
    const cleanUrl = this.router.url.split('?')[0];
    const segments = cleanUrl.split('/');
    const repIndex = segments.indexOf('representative');
    if (repIndex !== -1 && segments.length > repIndex + 1) {
      const id = segments[repIndex + 1];
      if (id && !['overview', 'listing', 'ipo', 'team'].includes(id)) {
        return id;
      }
    }
    return null;
  }

  onContextChange(value: 'personal' | 'company'): void {
    if (!value) return;
    if (value === 'company' && this.companies().length === 0) {
      this.currentContext.set('personal');
      return;
    }

    const previousContext = this.currentContext();
    const previousCompanyId = this.selectedCompanyId();

    this.currentContext.set(value);
    this.closeMobileMenu();

    if (value === 'company') {
      let targetId = this.selectedCompanyId();
      if (!targetId || !this.companies().some(company => company.id === targetId)) {
        targetId = localStorage.getItem('tradesim_last_company_id');
      }
      if (!targetId || !this.companies().some(company => company.id === targetId)) {
        targetId = this.companies()[0]?.id ?? null;
      }

      if (targetId) {
        this.selectedCompanyId.set(targetId);
        Promise.resolve(this.router.navigate(['/app/representative', targetId, 'overview'])).then(navigated => {
          if (navigated === false) {
            this.currentContext.set(previousContext);
            this.selectedCompanyId.set(previousCompanyId);
          }
        });
      }
    } else {
      Promise.resolve(this.router.navigate(['/app/portfolio'])).then(navigated => {
        if (navigated === false) {
          this.currentContext.set(previousContext);
        }
      });
    }
  }

  onCompanyChange(id: string | null): void {
    if (!id) return;
    const previousId = this.selectedCompanyId();
    const previousStored = localStorage.getItem('tradesim_last_company_id');

    this.selectedCompanyId.set(id);
    localStorage.setItem('tradesim_last_company_id', id);
    this.closeMobileMenu();

    Promise.resolve(this.router.navigate(['/app/representative', id, 'overview'])).then(navigated => {
      if (navigated === false) {
        this.selectedCompanyId.set(previousId);
        if (previousStored) {
          localStorage.setItem('tradesim_last_company_id', previousStored);
        } else {
          localStorage.removeItem('tradesim_last_company_id');
        }
      }
    });
  }

  toggleCollapse(): void {
    this.isCollapsed.update(collapsed => !collapsed);
  }

  toggleMobileMenu(): void {
    this.isMobileMenuOpen.update(open => !open);
  }

  closeMobileMenu(): void {
    this.isMobileMenuOpen.set(false);
  }

  toggleNotificationMenu(): void {
    this.isNotificationMenuOpen.update(open => !open);
    this.closeMobileMenu();
  }

  onNotificationClick(notif: AppNotification): void {
    if (!notif.isRead) {
      this.notificationService.markAsRead(notif.id);
    }

    this.isNotificationMenuOpen.set(false);

    const targetUrl = this.resolveNotificationUrl(notif);
    if (!targetUrl) return;

    const currentPath = this.router.url.split('?')[0];
    const targetPath = targetUrl.split('?')[0];

    this.router.navigateByUrl(targetUrl).then(() => {
      if (currentPath === targetPath) {
        this.notificationService.triggerEvent(notif);
      }
    });
  }

  private resolveNotificationUrl(notif: AppNotification): string | null {
    if (notif.actionUrl) {
      return notif.actionUrl;
    }

    const fallbackCompanyId = this.selectedCompanyId() || this.companies()[0]?.id;

    switch (notif.type) {
      case 'WALLET_REQUEST':
        return '/app/wallet';
      case 'IPO_ALLOTMENT':
        return '/app/ipo?tab=APPLIED';
      case 'ORDER_FILLED':
      case 'ORDER_CANCELLED':
        return '/app/order';
      case 'MARGIN_LIQUIDATION':
      case 'CAP_TABLE_ALLOCATION':
      case 'ROLE_CHANGE':
        return '/app/portfolio';
      case 'LISTING_REQUEST':
        return fallbackCompanyId ? `/app/representative/${fallbackCompanyId}/listing` : null;
      case 'IPO_REQUEST':
        return fallbackCompanyId ? `/app/representative/${fallbackCompanyId}/ipo` : null;
      case 'COMPANY_UPDATE':
        return fallbackCompanyId ? `/app/representative/${fallbackCompanyId}/overview` : '/app/portfolio';
      default:
        return null;
    }
  }

  clearNotifications(): void {
    this.notificationService.clearAll();
    this.isNotificationMenuOpen.set(false);
  }

  onLogoutClick(): void {
    this.dialogService.open({
      title: 'Confirm Logout',
      message: 'Are you sure you want to log out of your account?',
      primaryLabel: 'Logout',
      primaryVariant: 'danger',
      secondaryLabel: 'Cancel',
      isBlocking: true,
      showClose: true,
      onPrimary: () => {
        this.authService.logout().subscribe({
          error: () => { }
        });
      }
    });
  }
}