import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, Subject } from 'rxjs';
import { vi } from 'vitest';
import { signal } from '@angular/core';
import { Workspace } from './workspace';
import { AuthService } from '../services/auth/auth-service';
import { UserService } from '../services/user/user-service';
import { CompanyService } from '../services/company/company-service';
import { DataSyncService } from '../services/data-sync/data-sync-service';
import { NotificationService } from '../services/notification/notification-service';
import { MarketDataService } from '../services/market-data/market-data-service';
import { DialogService } from '../shared/components/dialog/dialog.service';
import { Role } from '../constants/auth';
import { AppNotification } from '../models/notification';

describe('Workspace', () => {
  let component: Workspace;
  let fixture: ComponentFixture<Workspace>;
  let authServiceMock: any;
  let userServiceMock: any;
  let companyServiceMock: any;
  let dataSyncServiceMock: any;
  let notificationServiceMock: any;
  let marketDataServiceMock: any;
  let dialogServiceMock: any;
  let notificationEvents$: Subject<AppNotification>;
  let router: Router;

  beforeAll(() => {
    vi.stubGlobal('ResizeObserver', vi.fn().mockImplementation(() => ({
      observe: vi.fn(),
      unobserve: vi.fn(),
      disconnect: vi.fn(),
    })));
    vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })));
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  beforeEach(async () => {
    notificationEvents$ = new Subject<AppNotification>();

    authServiceMock = {
      isLoggedIn: vi.fn().mockReturnValue(true),
      currentUser: signal({ role: Role.companyRepresentative, username: 'rep' }),
      refreshSession: vi.fn().mockReturnValue(of({})),
      logout: vi.fn().mockReturnValue(of(void 0))
    };

    userServiceMock = {
      getProfile: vi.fn().mockReturnValue(of({
        id: 'usr-1',
        fullName: 'Test Rep',
        email: 'rep@test.com',
        role: Role.companyRepresentative
      }))
    };

    companyServiceMock = {
      getAssignedCompanies: vi.fn().mockReturnValue(of([
        { id: 'comp-1', name: 'Test Company 1', primaryContactId: 'usr-1' },
        { id: 'comp-2', name: 'Test Company 2', primaryContactId: 'usr-2' }
      ]))
    };

    dataSyncServiceMock = {
      connect: vi.fn(),
      disconnect: vi.fn()
    };

    notificationServiceMock = {
      notifications: signal([]),
      unreadCount: signal(0),
      notificationEvents$,
      connect: vi.fn(),
      disconnect: vi.fn(),
      fetchHistory: vi.fn().mockReturnValue(of([])),
      markAsRead: vi.fn(),
      clearAll: vi.fn(),
      triggerEvent: vi.fn()
    };

    marketDataServiceMock = {
      latestStockTick: signal(null),
      latestIndexTick: signal(null),
      connect: vi.fn(),
      disconnect: vi.fn()
    };

    dialogServiceMock = {
      open: vi.fn().mockImplementation((config: any) => {
        if (config.onPrimary) config.onPrimary();
      })
    };

    vi.spyOn(Storage.prototype, 'getItem').mockReturnValue(null);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { });

    await TestBed.configureTestingModule({
      imports: [Workspace],
      providers: [
        provideRouter([
          { path: '**', component: Workspace }
        ]),
        { provide: AuthService, useValue: authServiceMock },
        { provide: UserService, useValue: userServiceMock },
        { provide: CompanyService, useValue: companyServiceMock },
        { provide: DataSyncService, useValue: dataSyncServiceMock },
        { provide: NotificationService, useValue: notificationServiceMock },
        { provide: MarketDataService, useValue: marketDataServiceMock },
        { provide: DialogService, useValue: dialogServiceMock }
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate');

    fixture = TestBed.createComponent(Workspace);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should create the workspace component', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('should load profile, assigned companies, and connect sockets on init', () => {
    fixture.detectChanges();

    expect(marketDataServiceMock.connect).toHaveBeenCalled();
    expect(userServiceMock.getProfile).toHaveBeenCalled();
    expect(companyServiceMock.getAssignedCompanies).toHaveBeenCalled();
    expect(notificationServiceMock.connect).toHaveBeenCalled();
    expect(notificationServiceMock.fetchHistory).toHaveBeenCalled();
    expect(component.userProfile()?.id).toBe('usr-1');
    expect(component.companies().length).toBe(2);
  });

  it('should sync state with url on NavigationEnd', async () => {
    fixture.detectChanges();

    await router.navigateByUrl('/app/representative/comp-2/overview');

    expect(component.currentContext()).toBe('company');
    expect(component.selectedCompanyId()).toBe('comp-2');
    expect(Storage.prototype.setItem).toHaveBeenCalledWith('tradesim_last_company_id', 'comp-2');
  });

  it('should refresh session and drop to personal mode on ROLE_CHANGE demotion', async () => {
    fixture.detectChanges();
    await router.navigateByUrl('/app/representative/comp-1/overview');

    userServiceMock.getProfile.mockReturnValue(of({
      id: 'usr-1',
      fullName: 'Test Rep',
      email: 'rep@test.com',
      role: Role.user
    }));

    notificationEvents$.next({
      id: 'n-role',
      message: 'Role updated',
      referenceId: 'usr-1',
      actionUrl: '/app/portfolio',
      type: 'ROLE_CHANGE',
      isRead: false,
      createdAt: '2026-11-28T00:00:00Z'
    });

    expect(authServiceMock.refreshSession).toHaveBeenCalled();
    expect(component.companies()).toEqual([]);
    expect(component.currentContext()).toBe('personal');
    expect(router.navigate).toHaveBeenCalledWith(['/app/portfolio'], { replaceUrl: true });
  });

  it('should drop to personal mode and disable company tab when all companies are revoked', async () => {
    fixture.detectChanges();
    await router.navigateByUrl('/app/representative/comp-1/overview');

    companyServiceMock.getAssignedCompanies.mockReturnValue(of([]));

    notificationEvents$.next({
      id: 'n-revoke',
      message: 'Revoked',
      referenceId: 'a-1',
      actionUrl: '/app/portfolio',
      type: 'COMPANY_UPDATE',
      isRead: false,
      createdAt: '2026-11-28T00:00:00Z'
    });

    expect(component.companies()).toEqual([]);
    expect(component.selectedCompanyId()).toBeNull();
    expect(component.currentContext()).toBe('personal');
    expect(component.contextOptions().find(o => o.value === 'company')?.disabled).toBe(true);
    expect(router.navigate).toHaveBeenCalledWith(['/app/portfolio'], { replaceUrl: true });
  });

  it('should mark notification read, navigate, and trigger in-place refresh when on same route', async () => {
    fixture.detectChanges();
    await router.navigateByUrl('/app/wallet');

    const notif: AppNotification = {
      id: 'n-1',
      message: 'Wallet approved',
      referenceId: 'wal-1',
      actionUrl: '/app/wallet',
      type: 'WALLET_REQUEST',
      isRead: false,
      createdAt: '2026-11-28T00:00:00Z'
    };

    component.onNotificationClick(notif);
    await fixture.whenStable();

    expect(notificationServiceMock.markAsRead).toHaveBeenCalledWith('n-1');
    expect(component.isNotificationMenuOpen()).toBe(false);
    expect(notificationServiceMock.triggerEvent).toHaveBeenCalledWith(notif);
  });

  it('should change context to personal and navigate', () => {
    fixture.detectChanges();

    component.onContextChange('personal');

    expect(component.currentContext()).toBe('personal');
    expect(router.navigate).toHaveBeenCalledWith(['/app/portfolio']);
  });

  it('should change context to company, fallback to first company if no targetId, and navigate', () => {
    fixture.detectChanges();

    component.onContextChange('company');

    expect(component.currentContext()).toBe('company');
    expect(component.selectedCompanyId()).toBe('comp-1');
    expect(router.navigate).toHaveBeenCalledWith(['/app/representative', 'comp-1', 'overview']);
  });

  it('should revert context if navigation is cancelled by unsaved changes guard', async () => {
    fixture.detectChanges();
    await router.navigateByUrl('/app/representative/comp-1/listing');
    vi.mocked(router.navigate).mockResolvedValueOnce(false);

    component.onContextChange('personal');
    await Promise.resolve();

    expect(component.currentContext()).toBe('company');
  });

  it('should handle company change and navigate', () => {
    fixture.detectChanges();

    component.onCompanyChange('comp-2');

    expect(component.selectedCompanyId()).toBe('comp-2');
    expect(Storage.prototype.setItem).toHaveBeenCalledWith('tradesim_last_company_id', 'comp-2');
    expect(router.navigate).toHaveBeenCalledWith(['/app/representative', 'comp-2', 'overview']);
  });

  it('should toggle collapse state', () => {
    expect(component.isCollapsed()).toBe(false);
    component.toggleCollapse();
    expect(component.isCollapsed()).toBe(true);
  });

  it('should toggle mobile menu state', () => {
    expect(component.isMobileMenuOpen()).toBe(false);
    component.toggleMobileMenu();
    expect(component.isMobileMenuOpen()).toBe(true);
    component.closeMobileMenu();
    expect(component.isMobileMenuOpen()).toBe(false);
  });

  it('should open logout dialog and call logout on confirm', () => {
    fixture.detectChanges();

    component.onLogoutClick();

    expect(dialogServiceMock.open).toHaveBeenCalled();
    expect(authServiceMock.logout).toHaveBeenCalled();
  });
});