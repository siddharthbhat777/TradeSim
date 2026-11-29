import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { signal } from '@angular/core';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { vi } from 'vitest';
import { Ipo } from './ipo';
import { IpoService } from '../../../services/ipo/ipo-service';
import { StockService } from '../../../services/stock/stock-service';
import { TradingAccountService } from '../../../services/trading-account/trading-account-service';
import { NotificationService } from '../../../services/notification/notification-service';
import { DialogService } from '../../../shared/components/dialog/dialog.service';
import { ToastService } from '../../../shared/components/toast/toast.service';

describe('Ipo', () => {
  let component: Ipo;
  let fixture: ComponentFixture<Ipo>;
  let queryParams$: BehaviorSubject<Record<string, string>>;

  beforeEach(async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockImplementation(query => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })));

    queryParams$ = new BehaviorSubject<Record<string, string>>({});

    await TestBed.configureTestingModule({
      imports: [Ipo],
      providers: [
        { provide: ActivatedRoute, useValue: { queryParams: queryParams$.asObservable() } },
        {
          provide: IpoService,
          useValue: {
            getOpenIpos: vi.fn().mockReturnValue(of([])),
            getMySubscriptions: vi.fn().mockReturnValue(of([])),
            getUpcomingIpos: vi.fn().mockReturnValue(of([]))
          }
        },
        { provide: StockService, useValue: { getStocks: vi.fn().mockReturnValue(of([])) } },
        {
          provide: TradingAccountService,
          useValue: { tradingAccount: signal({ baseCurrency: 'INR' }), loadTradingAccount: vi.fn() }
        },
        { provide: NotificationService, useValue: { notificationEvents$: new Subject() } },
        { provide: DialogService, useValue: { open: vi.fn() } },
        { provide: ToastService, useValue: { success: vi.fn(), danger: vi.fn() } }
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

  it('should switch activeTab when query param tab changes', () => {
    queryParams$.next({ tab: 'APPLIED' });
    expect(component.activeTab()).toBe('APPLIED');

    queryParams$.next({ tab: 'UPCOMING' });
    expect(component.activeTab()).toBe('UPCOMING');
  });
});