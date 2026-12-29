import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { Settings } from './settings';
import { UserService } from '../../../services/user/user-service';
import { TradingAccountService } from '../../../services/trading-account/trading-account-service';
import { AuthService } from '../../../services/auth/auth-service';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { DialogService } from '../../../shared/components/dialog/dialog.service';
import { ThemeService } from '../../../services/theme-service';
import { SimulationService } from '../../../services/simulation/simulation-service';
import { SettingsLockStatusResponse } from '../../../models/user';

describe('Settings', () => {
  let component: Settings;
  let fixture: ComponentFixture<Settings>;

  const mockProfile = {
    id: '1', fullName: 'John Doe', username: 'john', email: 'john@example.com',
    linkedBankName: 'Test Bank', role: 'USER', accountStatus: 'ACTIVE',
    themePreference: 'SYSTEM', countryCode: 'IN', lastLogin: null
  };

  const mockAccount = {
    id: '1', userId: '1', baseCurrency: 'INR', marginLoan: 0, leverage: 5, maintenanceMarginPercent: 25
  };

  const unlockedDemoOffStatus: SettingsLockStatusResponse = {
    demoModeActive: false,
    unlocked: true,
    unlockedUntil: null,
    remainingSeconds: 0
  };

  const lockedDemoOnStatus: SettingsLockStatusResponse = {
    demoModeActive: true,
    unlocked: false,
    unlockedUntil: null,
    remainingSeconds: 0
  };

  const unlockedDemoOnStatus: SettingsLockStatusResponse = {
    demoModeActive: true,
    unlocked: true,
    unlockedUntil: '2026-12-28T16:10:00Z',
    remainingSeconds: 600
  };

  const mockSimStatus = {
    visibilityMode: 'ALL' as const,
    tradingBotsEnabled: true,
    corporateBotsEnabled: true,
    ignoreMarketHours: true,
    tickIntervalSeconds: 3,
    volatilityMultiplier: 1,
    marketRegime: 'NORMAL' as const,
    totalBots: 24,
    marketMakerCount: 3,
    trendFollowerCount: 3,
    meanReverterCount: 3,
    retailNoiseCount: 3,
    corporateBotCount: 12,
    activeBotOrders: 0
  };

  const mockUserService = {
    getProfile: vi.fn().mockReturnValue(of(mockProfile)),
    getSettingsLockStatus: vi.fn().mockReturnValue(of(unlockedDemoOffStatus)),
    sendSettingsUnlockOtp: vi.fn().mockReturnValue(of(void 0)),
    unlockSettings: vi.fn().mockReturnValue(of(unlockedDemoOnStatus)),
    lockSettings: vi.fn().mockReturnValue(of(lockedDemoOnStatus)),
    updateProfile: vi.fn().mockReturnValue(of(mockProfile)),
    revealBankBalance: vi.fn().mockReturnValue(of({ bankBalance: 75000 })),
    updateTheme: vi.fn().mockReturnValue(of(mockProfile)),
    initiateEmailChange: vi.fn().mockReturnValue(of(void 0)),
    verifyEmailChange: vi.fn().mockReturnValue(of(mockProfile)),
    changePassword: vi.fn().mockReturnValue(of(void 0))
  };

  const mockTradingAccountService = {
    getTradingAccount: vi.fn().mockReturnValue(of(mockAccount))
  };

  const currentUserSignal = signal({ role: 'USER', username: 'john' });

  const mockAuthService = {
    currentUser: currentUserSignal,
    requestOtp: vi.fn().mockReturnValue(of(void 0)),
    resetPassword: vi.fn().mockReturnValue(of(void 0)),
    deactivateAccount: vi.fn().mockReturnValue(of(void 0)),
    logout: vi.fn(),
    clearSession: vi.fn()
  };

  const mockToastService = {
    success: vi.fn(),
    danger: vi.fn(),
    info: vi.fn(),
    warning: vi.fn()
  };

  const mockDialogService = {
    open: vi.fn()
  };

  const mockThemeService = {
    setTheme: vi.fn()
  };

  const mockSimulationService = {
    getStatus: vi.fn().mockReturnValue(of(mockSimStatus)),
    updateConfig: vi.fn().mockImplementation((req: any) => of({ ...mockSimStatus, ...req })),
    triggerCorporateCycle: vi.fn().mockReturnValue(of(mockSimStatus))
  };

  beforeAll(() => {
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
  });

  beforeEach(async () => {
    vi.clearAllMocks();
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined)
      }
    });
    currentUserSignal.set({ role: 'USER', username: 'john' });
    mockUserService.getProfile.mockReturnValue(of(mockProfile));
    mockUserService.getSettingsLockStatus.mockReturnValue(of(unlockedDemoOffStatus));

    await TestBed.configureTestingModule({
      imports: [Settings],
      providers: [
        { provide: UserService, useValue: mockUserService },
        { provide: TradingAccountService, useValue: mockTradingAccountService },
        { provide: AuthService, useValue: mockAuthService },
        { provide: ToastService, useValue: mockToastService },
        { provide: DialogService, useValue: mockDialogService },
        { provide: ThemeService, useValue: mockThemeService },
        { provide: SimulationService, useValue: mockSimulationService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(Settings);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    fixture?.destroy();
  });

  it('should create the Settings component', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('should initialize forms properly', () => {
    fixture.detectChanges();
    expect(component.profileForm).toBeDefined();
    expect(component.emailForm).toBeDefined();
    expect(component.standardPasswordForm).toBeDefined();
  });

  it('should load profile and trading account for regular user without rendering simulation controls', () => {
    fixture.detectChanges();

    expect(mockUserService.getProfile).toHaveBeenCalled();
    expect(mockUserService.getSettingsLockStatus).toHaveBeenCalled();
    expect(mockTradingAccountService.getTradingAccount).toHaveBeenCalled();
    expect(mockSimulationService.getStatus).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('app-simulation-controls')).toBeNull();
    expect(component.profile()).toEqual(mockProfile);
    expect(component.baseCurrency()).toBe('INR');
    expect(mockThemeService.setTheme).toHaveBeenCalledWith('SYSTEM');
  });

  it('should display read-only username, country, and base currency and copy username to clipboard', async () => {
    fixture.detectChanges();

    const usernameInput = fixture.nativeElement.querySelector('input[aria-label="Username"]') as HTMLInputElement;
    const countryInput = fixture.nativeElement.querySelector('input[aria-label="Country"]') as HTMLInputElement;
    const currencyInput = fixture.nativeElement.querySelector('input[aria-label="Base Currency"]') as HTMLInputElement;

    expect(usernameInput).not.toBeNull();
    expect(usernameInput.value).toBe('john');
    expect(usernameInput.readOnly).toBe(true);

    expect(countryInput).not.toBeNull();
    expect(countryInput.value).toBe('India');
    expect(countryInput.readOnly).toBe(true);

    expect(currencyInput).not.toBeNull();
    expect(currencyInput.value).toContain('INR');
    expect(currencyInput.readOnly).toBe(true);

    component.copyUsername();
    await Promise.resolve();

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('john');
    expect(component.usernameCopied()).toBe(true);
    expect(mockToastService.success).toHaveBeenCalledWith('Username copied to clipboard.');
  });

  it('should toggle password visibility on standard password fields and reset on mode switch', () => {
    fixture.detectChanges();

    const currentInput = fixture.nativeElement.querySelector('input[formControlName="currentPassword"]') as HTMLInputElement;
    expect(currentInput.type).toBe('password');

    component.showCurrentPassword.set(true);
    fixture.detectChanges();
    expect(currentInput.type).toBe('text');

    component.openForgotPassword();
    expect(component.showCurrentPassword()).toBe(false);
  });

  it('should render simulation controls and hide base currency for admin user', () => {
    currentUserSignal.set({ role: 'ADMIN', username: 'admin' });
    mockUserService.getProfile.mockReturnValue(of({ ...mockProfile, role: 'ADMIN' }));

    fixture.detectChanges();

    expect(component.isAdmin()).toBe(true);
    expect(fixture.nativeElement.querySelector('app-simulation-controls')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('input[aria-label="Country"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('input[aria-label="Base Currency"]')).toBeNull();
    expect(mockSimulationService.getStatus).toHaveBeenCalledTimes(1);
  });

  it('should submit profile update on saveProfile', () => {
    fixture.detectChanges();

    component.profileForm.patchValue({ fullName: 'Jane Doe', linkedBankName: 'New Bank' });
    component.profileForm.markAsDirty();

    const updatedProfile = { ...mockProfile, fullName: 'Jane Doe', linkedBankName: 'New Bank' };
    mockUserService.updateProfile.mockReturnValueOnce(of(updatedProfile));

    component.saveProfile();

    expect(mockUserService.updateProfile).toHaveBeenCalledWith({ fullName: 'Jane Doe', linkedBankName: 'New Bank' });
    expect(component.profile()?.fullName).toBe('Jane Doe');
    expect(mockToastService.success).toHaveBeenCalledWith('Profile changes saved.');
  });

  it('should reveal bank balance when valid password is supplied', () => {
    fixture.detectChanges();
    component.balanceForm.patchValue({ password: 'Password123!' });

    component.revealBalance();

    expect(mockUserService.revealBankBalance).toHaveBeenCalledWith({ password: 'Password123!' });
    expect(component.bankBalance()).toBe(75000);
  });

  it('should switch between standard and forgot password modes', () => {
    fixture.detectChanges();
    expect(component.securityMode()).toBe('standard');

    component.openForgotPassword();
    expect(component.securityMode()).toBe('forgot');

    component.returnToStandardPassword();
    expect(component.securityMode()).toBe('standard');
  });

  it('should lock sensitive forms in Demo Mode while keeping theme and bank balance interactive', () => {
    mockUserService.getSettingsLockStatus.mockReturnValueOnce(of(lockedDemoOnStatus));
    fixture.detectChanges();

    expect(component.isDemoModeActive()).toBe(true);
    expect(component.isSettingsLocked()).toBe(true);
    expect(component.profileForm.disabled).toBe(true);
    expect(component.emailForm.disabled).toBe(true);
    expect(component.standardPasswordForm.disabled).toBe(true);

    component.saveProfile();
    component.requestDeactivation();
    expect(mockUserService.updateProfile).not.toHaveBeenCalled();
    expect(mockDialogService.open).not.toHaveBeenCalled();

    component.balanceForm.patchValue({ password: 'Password123!' });
    component.revealBalance();
    expect(mockUserService.revealBankBalance).toHaveBeenCalledWith({ password: 'Password123!' });

    mockUserService.updateTheme.mockReturnValueOnce(of({ ...mockProfile, themePreference: 'DARK' }));
    component.markThemeInteraction();
    component.updateTheme('DARK');
    expect(mockUserService.updateTheme).toHaveBeenCalledWith('DARK');
  });

  it('should unlock settings after OTP verification and allow manual relock', () => {
    mockUserService.getSettingsLockStatus.mockReturnValueOnce(of(lockedDemoOnStatus));
    fixture.detectChanges();

    component.openUnlockModal();
    expect(component.showUnlockModal()).toBe(true);

    component.sendUnlockOtp();
    expect(mockUserService.sendSettingsUnlockOtp).toHaveBeenCalledTimes(1);
    expect(component.unlockOtpSent()).toBe(true);

    component.unlockForm.patchValue({ otp: '123456' });
    component.confirmUnlockSettings();

    expect(mockUserService.unlockSettings).toHaveBeenCalledWith({ otp: '123456' });
    expect(component.showUnlockModal()).toBe(false);
    expect(component.isSettingsLocked()).toBe(false);
    expect(component.profileForm.enabled).toBe(true);
    expect(component.unlockSecondsRemaining()).toBe(600);

    component.lockSettingsNow();

    expect(mockUserService.lockSettings).toHaveBeenCalledTimes(1);
    expect(component.isSettingsLocked()).toBe(true);
    expect(component.profileForm.disabled).toBe(true);
  });
});