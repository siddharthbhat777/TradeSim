import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Wallet } from './wallet';
import { WalletService } from '../../../services/wallet/wallet-service';
import { TradingAccountService } from '../../../services/trading-account/trading-account-service';
import { LedgerService } from '../../../services/ledger/ledger-service';
import { NotificationService } from '../../../services/notification/notification-service';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { DialogService } from '../../../shared/components/dialog/dialog.service';
import { ForexService } from '../../../services/forex/forex-service';
import { AppNotification } from '../../../models/notification';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { signal } from '@angular/core';
import { of, Subject } from 'rxjs';

class ResizeObserverMock {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

describe('Wallet', () => {
  let component: Wallet;
  let fixture: ComponentFixture<Wallet>;
  let notificationEvents$: Subject<AppNotification>;
  let mockWalletService: any;
  let mockLedgerService: any;

  beforeEach(async () => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation(query => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
    vi.stubGlobal('ResizeObserver', ResizeObserverMock);

    notificationEvents$ = new Subject<AppNotification>();

    mockWalletService = {
      wallet: signal({
        multiCurrencyStatus: 'APPROVED',
        buckets: [{ currency: 'USD', balance: 1000, lockedBalance: 0, availableBalance: 1000 }],
        rejectionReason: null
      }),
      loadWallet: vi.fn(),
      requestMultiCurrency: vi.fn().mockReturnValue(of({}))
    };

    const mockTradingAccountService = {
      tradingAccount: signal({
        baseCurrency: 'USD'
      }),
      loadTradingAccount: vi.fn()
    };

    mockLedgerService = {
      getMyLedger: vi.fn().mockReturnValue(of([
        { id: '1', type: 'DEPOSIT', description: 'Deposit', amount: 100, currency: 'USD', balanceAfter: 100, createdAt: new Date().toISOString() },
        { id: '2', type: 'BUY_ORDER_MARGIN_LOCK', description: 'Locked margin', amount: 50, currency: 'USD', balanceAfter: 100, createdAt: new Date().toISOString() },
        { id: '3', type: 'BUY_ORDER_MARGIN_UNLOCK', description: 'Unlocked margin', amount: 50, currency: 'USD', balanceAfter: 100, createdAt: new Date().toISOString() }
      ]))
    };

    const mockToastService = {
      success: vi.fn()
    };

    const mockDialogService = {
      open: vi.fn().mockImplementation((config: any) => {
        if (config.onPrimary) config.onPrimary();
      })
    };

    const mockForexService = {
      countries: signal([{ code: 'IN', name: 'India' }]),
      isCountriesLoaded: signal(true),
      loadCountries: vi.fn(),
      fetchCountries: vi.fn().mockReturnValue(of([{ code: 'IN', name: 'India' }])),
      getCountryName: vi.fn().mockReturnValue('India'),
      getSupportedCurrencies: vi.fn().mockReturnValue(of(['INR', 'USD'])),
      getCurrencyForCountry: vi.fn().mockReturnValue(of('INR')),
      getExchangeRate: vi.fn().mockReturnValue(of(1))
    };

    await TestBed.configureTestingModule({
      imports: [Wallet],
      providers: [
        { provide: WalletService, useValue: mockWalletService },
        { provide: TradingAccountService, useValue: mockTradingAccountService },
        { provide: LedgerService, useValue: mockLedgerService },
        { provide: NotificationService, useValue: { notificationEvents$ } },
        { provide: ToastService, useValue: mockToastService },
        { provide: DialogService, useValue: mockDialogService },
        { provide: ForexService, useValue: mockForexService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(Wallet);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should refresh wallet and ledger on WALLET_REQUEST notification', () => {
    mockWalletService.loadWallet.mockClear();
    mockLedgerService.getMyLedger.mockClear();

    notificationEvents$.next({
      id: 'n-1',
      message: 'Approved',
      referenceId: 'wal-1',
      actionUrl: '/app/wallet',
      type: 'WALLET_REQUEST',
      isRead: false,
      createdAt: '2026-11-28T00:00:00Z'
    });

    expect(mockWalletService.loadWallet).toHaveBeenCalledTimes(1);
    expect(mockLedgerService.getMyLedger).toHaveBeenCalledTimes(1);
  });

  it('should treat UNLOCK entries as CREDIT and LOCK entries as DEBIT', () => {
    component.activeDirection.set('CREDIT');
    expect(component.filteredLedger().map(e => e.type)).toEqual(['DEPOSIT', 'BUY_ORDER_MARGIN_UNLOCK']);

    component.activeDirection.set('DEBIT');
    expect(component.filteredLedger().map(e => e.type)).toEqual(['BUY_ORDER_MARGIN_LOCK']);

    expect(component.getLedgerBadgeColor('BUY_ORDER_MARGIN_UNLOCK')).toBe('success');
    expect(component.getLedgerBadgeColor('BUY_ORDER_MARGIN_LOCK')).toBe('warning');
  });
});