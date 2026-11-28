import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of, Subject } from 'rxjs';
import { vi } from 'vitest';
import { AppliedIpos } from './applied-ipos';
import { IpoService } from '../../../../services/ipo/ipo-service';
import { StockService } from '../../../../services/stock/stock-service';
import { TradingAccountService } from '../../../../services/trading-account/trading-account-service';
import { NotificationService } from '../../../../services/notification/notification-service';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { AppNotification } from '../../../../models/notification';

describe('AppliedIpos', () => {
  let component: AppliedIpos;
  let fixture: ComponentFixture<AppliedIpos>;
  let notificationEvents$: Subject<AppNotification>;
  let mockIpoService: { getMySubscriptions: ReturnType<typeof vi.fn> };
  let mockStockService: { getStocks: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    notificationEvents$ = new Subject<AppNotification>();

    mockIpoService = {
      getMySubscriptions: vi.fn().mockReturnValue(of([]))
    };

    mockStockService = {
      getStocks: vi.fn().mockReturnValue(of([]))
    };

    const mockTradingAccountService = {
      tradingAccount: signal(null),
      loadTradingAccount: vi.fn()
    };

    const mockToastService = {
      success: vi.fn(),
      danger: vi.fn()
    };

    await TestBed.configureTestingModule({
      imports: [AppliedIpos],
      providers: [
        { provide: IpoService, useValue: mockIpoService },
        { provide: StockService, useValue: mockStockService },
        { provide: TradingAccountService, useValue: mockTradingAccountService },
        { provide: NotificationService, useValue: { notificationEvents$ } },
        { provide: ToastService, useValue: mockToastService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(AppliedIpos);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should reload subscriptions when IPO_ALLOTMENT notification arrives', () => {
    mockIpoService.getMySubscriptions.mockClear();

    notificationEvents$.next({
      id: 'n-1',
      message: 'Allotted',
      referenceId: 'sub-1',
      actionUrl: '/app/ipo?tab=APPLIED',
      type: 'IPO_ALLOTMENT',
      isRead: false,
      createdAt: '2026-11-28T00:00:00Z'
    });

    expect(mockIpoService.getMySubscriptions).toHaveBeenCalledTimes(1);
  });
});