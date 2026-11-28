import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { describe, it, expect, beforeEach, vi } from 'vitest';

import { Ipo } from './ipo';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { CompanyService } from '../../../../services/company/company-service';
import { StockService } from '../../../../services/stock/stock-service';
import { IpoService } from '../../../../services/ipo/ipo-service';
import { UserService } from '../../../../services/user/user-service';
import { NotificationService } from '../../../../services/notification/notification-service';
import { AppNotification } from '../../../../models/notification';

describe('Ipo', () => {
  let component: Ipo;
  let fixture: ComponentFixture<Ipo>;
  let queryParams$: BehaviorSubject<Record<string, string>>;
  let notificationEvents$: Subject<AppNotification>;

  const mockToastService = {
    success: vi.fn(),
    danger: vi.fn()
  };

  const mockCompanyService = {
    getCompany: vi.fn(),
    getRepresentatives: vi.fn()
  };

  const mockStockService = {
    getStocks: vi.fn()
  };

  const mockIpoService = {
    getCompanyIpoOffers: vi.fn(),
    submitIpoOffer: vi.fn(),
    getSubscriptionsForOffer: vi.fn()
  };

  const mockUserService = {
    getProfile: vi.fn()
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    queryParams$ = new BehaviorSubject<Record<string, string>>({});
    notificationEvents$ = new Subject<AppNotification>();

    mockCompanyService.getCompany.mockReturnValue(of({ id: 'test-company-123', name: 'Test Corp' }));
    mockCompanyService.getRepresentatives.mockReturnValue(of([
      { userId: 'user-1', fullName: 'John Doe', status: 'ACTIVE', assignmentRole: 'PRIMARY_CONTACT' }
    ]));
    mockUserService.getProfile.mockReturnValue(of({ id: 'user-1' }));
    mockStockService.getStocks.mockReturnValue(of([]));
    mockIpoService.getCompanyIpoOffers.mockReturnValue(of([]));
    mockIpoService.getSubscriptionsForOffer.mockReturnValue(of([]));

    const mockActivatedRoute = {
      paramMap: of(convertToParamMap({ companyId: 'test-company-123' })),
      queryParams: queryParams$.asObservable(),
      parent: {
        snapshot: { paramMap: convertToParamMap({ companyId: 'test-company-123' }) }
      },
      snapshot: {
        paramMap: convertToParamMap({ companyId: 'test-company-123' })
      }
    };

    await TestBed.configureTestingModule({
      imports: [Ipo],
      providers: [
        { provide: ActivatedRoute, useValue: mockActivatedRoute },
        { provide: ToastService, useValue: mockToastService },
        { provide: CompanyService, useValue: mockCompanyService },
        { provide: StockService, useValue: mockStockService },
        { provide: IpoService, useValue: mockIpoService },
        { provide: UserService, useValue: mockUserService },
        { provide: NotificationService, useValue: { notificationEvents$ } }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(Ipo);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load dashboard data on init', () => {
    expect(component.companyId()).toBe('test-company-123');
    expect(component.company()?.name).toBe('Test Corp');
    expect(component.isPrimaryContact()).toBe(true);
    expect(component.isLoading()).toBe(false);
  });

  it('should switch to HISTORY tab from query params and close draft view', () => {
    component.isApplying.set(true);
    queryParams$.next({ tab: 'HISTORY' });

    expect(component.activeTab()).toBe('HISTORY');
    expect(component.isApplying()).toBe(false);
  });

  it('should refresh offers and stocks on IPO_REQUEST notification', () => {
    mockIpoService.getCompanyIpoOffers.mockClear();
    mockStockService.getStocks.mockClear();

    notificationEvents$.next({
      id: 'n-1',
      message: 'IPO finalized',
      referenceId: 'ipo-1',
      actionUrl: '/app/representative/test-company-123/ipo?tab=HISTORY',
      type: 'IPO_REQUEST',
      isRead: false,
      createdAt: '2026-11-28T00:00:00Z'
    });

    expect(mockIpoService.getCompanyIpoOffers).toHaveBeenCalledWith('test-company-123');
    expect(mockStockService.getStocks).toHaveBeenCalledTimes(1);
  });

  it('should calculate total shares offered correctly', () => {
    component.ipoForm.patchValue({ sharesPerAllottee: 50, maxAllottees: 1000 });
    expect(component.totalSharesOffered()).toBe(50000);
  });

  it('should not submit if form is invalid', () => {
    component.ipoForm.patchValue({ issuePrice: 0 });
    component.submitApplication();
    expect(mockIpoService.submitIpoOffer).not.toHaveBeenCalled();
  });

  it('should submit payload successfully', () => {
    mockIpoService.submitIpoOffer.mockReturnValue(of({}));

    component.ipoForm.patchValue({
      stockId: 'stk-1',
      issuePrice: 100,
      sharesPerAllottee: 50,
      maxAllottees: 1000,
      subscriptionStartAt: '2026-09-01T10:00',
      subscriptionEndAt: '2026-09-10T10:00'
    });

    component.submitApplication();

    expect(component.isSubmitting()).toBe(false);
    expect(mockToastService.success).toHaveBeenCalledWith('IPO configuration submitted successfully.');
    expect(mockIpoService.submitIpoOffer).toHaveBeenCalled();
  });
});