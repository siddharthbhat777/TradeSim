import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FundManager } from './fund-manager';
import { WalletService } from '../../../services/wallet/wallet-service';
import { ForexService } from '../../../services/forex/forex-service';
import { TradingAccountService } from '../../../services/trading-account/trading-account-service';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { DialogService } from '../../../shared/components/dialog/dialog.service';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { signal } from '@angular/core';
import { of } from 'rxjs';

class ResizeObserverMock {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

describe('FundManager', () => {
  let component: FundManager;
  let fixture: ComponentFixture<FundManager>;
  let mockWalletService: any;
  let mockDialogService: any;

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

    mockWalletService = {
      wallet: signal({
        multiCurrencyStatus: 'APPROVED',
        buckets: [
          { currency: 'USD', balance: 1000, availableBalance: 1000, lockedBalance: 0 },
          { currency: 'EUR', balance: 200, availableBalance: 200, lockedBalance: 0 }
        ]
      }),
      loadWallet: vi.fn(),
      deposit: vi.fn().mockReturnValue(of({})),
      convert: vi.fn().mockReturnValue(of({}))
    };

    const mockTradingAccountService = {
      tradingAccount: signal({ baseCurrency: 'USD' }),
      loadTradingAccount: vi.fn()
    };

    const mockForexService = {
      getSupportedCurrencies: vi.fn().mockReturnValue(of(['USD', 'EUR'])),
      getExchangeRate: vi.fn().mockReturnValue(of(0.92))
    };

    const mockToastService = {
      success: vi.fn(),
      danger: vi.fn()
    };

    mockDialogService = {
      open: vi.fn()
    };

    await TestBed.configureTestingModule({
      imports: [FundManager],
      providers: [
        { provide: WalletService, useValue: mockWalletService },
        { provide: TradingAccountService, useValue: mockTradingAccountService },
        { provide: ForexService, useValue: mockForexService },
        { provide: ToastService, useValue: mockToastService },
        { provide: DialogService, useValue: mockDialogService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(FundManager);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should open confirmation dialog before depositing and call walletService on confirm', () => {
    component.depositAmount.set(500);
    component.submitDeposit();

    expect(mockDialogService.open).toHaveBeenCalledTimes(1);
    expect(mockWalletService.deposit).not.toHaveBeenCalled();

    const dialogConfig = mockDialogService.open.mock.calls[0][0];
    expect(dialogConfig.title).toBe('Confirm Cash Deposit');
    expect(dialogConfig.messageHtml).toContain('$1,500.00');

    dialogConfig.onPrimary();
    expect(mockWalletService.deposit).toHaveBeenCalledWith({ amount: 500 });
  });

  it('should open confirmation dialog before converting and call walletService on confirm', () => {
    component.setMode('convert');
    component.sourceCurrency.set('USD');
    component.targetCurrency.set('EUR');
    component.currentRate.set(0.92);
    component.convertAmount.set(100);

    component.submitConversion();

    expect(mockDialogService.open).toHaveBeenCalledTimes(1);
    expect(mockWalletService.convert).not.toHaveBeenCalled();

    const dialogConfig = mockDialogService.open.mock.calls[0][0];
    expect(dialogConfig.title).toBe('Confirm Currency Conversion');

    dialogConfig.onPrimary();
    expect(mockWalletService.convert).toHaveBeenCalledWith({
      sourceCurrencyCode: 'USD',
      targetCurrencyCode: 'EUR',
      amountToConvert: 100
    });
  });
});