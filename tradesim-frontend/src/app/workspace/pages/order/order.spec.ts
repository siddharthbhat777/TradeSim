import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of, Subject } from 'rxjs';
import { vi } from 'vitest';
import { Order } from './order';
import { OrderService } from '../../../services/order/order-service';
import { TradingAccountService } from '../../../services/trading-account/trading-account-service';
import { NotificationService } from '../../../services/notification/notification-service';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { DialogService } from '../../../shared/components/dialog/dialog.service';
import { AppNotification } from '../../../models/notification';

describe('Order', () => {
  let component: Order;
  let fixture: ComponentFixture<Order>;
  let notificationEvents$: Subject<AppNotification>;
  let mockOrderService: any;

  beforeEach(async () => {
    notificationEvents$ = new Subject<AppNotification>();

    mockOrderService = {
      orders: signal([]),
      loadOrders: vi.fn(),
      cancelOrder: vi.fn().mockReturnValue(of(void 0))
    };

    const mockTradingAccountService = {
      tradingAccount: signal(null),
      loadTradingAccount: vi.fn()
    };

    const mockToastService = {
      success: vi.fn(),
      danger: vi.fn()
    };

    const mockDialogService = {
      open: vi.fn()
    };

    await TestBed.configureTestingModule({
      imports: [Order],
      providers: [
        { provide: OrderService, useValue: mockOrderService },
        { provide: TradingAccountService, useValue: mockTradingAccountService },
        { provide: NotificationService, useValue: { notificationEvents$ } },
        { provide: ToastService, useValue: mockToastService },
        { provide: DialogService, useValue: mockDialogService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(Order);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should reload orders when ORDER_CANCELLED or ORDER_FILLED notification arrives', () => {
    mockOrderService.loadOrders.mockClear();

    notificationEvents$.next({
      id: 'n-1',
      message: 'Cancelled',
      referenceId: 'o-1',
      actionUrl: '/app/order',
      type: 'ORDER_CANCELLED',
      isRead: false,
      createdAt: '2026-11-28T00:00:00Z'
    });

    expect(mockOrderService.loadOrders).toHaveBeenCalledTimes(1);
  });
});