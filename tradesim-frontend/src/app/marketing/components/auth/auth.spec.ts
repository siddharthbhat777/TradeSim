import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Auth } from './auth';
import { AuthService, DemoAccountsResponse } from '../../../services/auth/auth-service';
import { ForexService } from '../../../services/forex/forex-service';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { AuthStatus, OtpPurpose } from '../../../constants/auth';
import { ReactiveFormsModule } from '@angular/forms';
import { of } from 'rxjs';

describe('Auth', () => {
  let component: Auth;
  let fixture: ComponentFixture<Auth>;

  const mockDemoAccountsResponse: DemoAccountsResponse = {
    enabled: true,
    accounts: [
      {
        userId: 'trader-1',
        fullName: 'Aarav Mehta',
        username: 'demo_trader1',
        role: 'USER',
        countryCode: 'IN',
        baseCurrency: 'INR',
        multiCurrencyStatus: 'APPROVED',
        activePositionsCount: 8,
        openOrdersCount: 1,
        companyName: null,
        companyCode: null,
        companyAssignmentRole: null
      },
      {
        userId: 'rep-1',
        fullName: 'Priya Nair',
        username: 'demo_rep_primary',
        role: 'COMPANY_REPRESENTATIVE',
        countryCode: 'IN',
        baseCurrency: 'INR',
        multiCurrencyStatus: 'UNREQUESTED',
        activePositionsCount: 3,
        openOrdersCount: 0,
        companyName: 'NovaGrid Technologies Ltd',
        companyCode: 'NOVAGRID',
        companyAssignmentRole: 'PRIMARY_CONTACT'
      }
    ]
  };

  const mockAuthService = {
    showAuthDialog: signal({ show: true, status: AuthStatus.Login }),
    consumeDemoPickerRequest: vi.fn().mockReturnValue(false),
    loginUser: vi.fn(),
    getDemoAccounts: vi.fn().mockReturnValue(of(mockDemoAccountsResponse)),
    demoLogin: vi.fn().mockReturnValue(of({ accessToken: 'tok', username: 'demo_trader1', role: 'USER' })),
    registerUser: vi.fn(),
    reactivateAccount: vi.fn(),
    requestOtp: vi.fn().mockReturnValue(of(void 0)),
    resetPassword: vi.fn().mockReturnValue(of(void 0))
  };

  const mockRouter = {
    navigate: vi.fn()
  };

  const mockForexService = {
    countries: signal([{ code: 'IN', name: 'India' }]),
    isCountriesLoaded: signal(true),
    loadCountries: vi.fn(),
    fetchCountries: vi.fn().mockReturnValue(of([{ code: 'IN', name: 'India' }])),
    getCountryName: vi.fn().mockReturnValue('India'),
    getSupportedCurrencies: vi.fn().mockReturnValue(of(['INR', 'USD'])),
    getCurrencyForCountry: vi.fn().mockReturnValue(of('{"currencies":["INR"],"timezones":["Asia/Kolkata"]}'))
  };

  const mockToast = {
    success: vi.fn(),
    danger: vi.fn()
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    mockAuthService.showAuthDialog.set({ show: true, status: AuthStatus.Login });
    mockAuthService.consumeDemoPickerRequest.mockReturnValue(false);
    mockAuthService.getDemoAccounts.mockReturnValue(of(mockDemoAccountsResponse));
    mockAuthService.demoLogin.mockReturnValue(of({ accessToken: 'tok', username: 'demo_trader1', role: 'USER' }));
    mockAuthService.requestOtp.mockReturnValue(of(void 0));
    mockAuthService.resetPassword.mockReturnValue(of(void 0));

    await TestBed.configureTestingModule({
      imports: [Auth, ReactiveFormsModule],
      providers: [
        { provide: AuthService, useValue: mockAuthService },
        { provide: Router, useValue: mockRouter },
        { provide: ForexService, useValue: mockForexService },
        { provide: ToastService, useValue: mockToast }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(Auth);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    fixture?.destroy();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show Try Instant Demo trigger on both login and register views when demo accounts are enabled', () => {
    expect(component.isDemoLoginEnabled()).toBe(true);
    expect(fixture.nativeElement.querySelector('.demo-trigger-btn')).not.toBeNull();

    component.switchMode(AuthStatus.Register);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.demo-trigger-btn')).not.toBeNull();
  });

  it('should open demo picker grouped by role and sign in via userId', () => {
    const closeSpy = vi.spyOn(component.showAuth, 'emit');

    component.openDemoPicker();
    fixture.detectChanges();

    expect(component.showDemoPicker()).toBe(true);
    expect(component.demoTraders().length).toBe(1);
    expect(component.demoRepresentatives().length).toBe(1);
    expect(fixture.nativeElement.querySelectorAll('.demo-account-card').length).toBe(2);

    component.demoLogin('trader-1');

    expect(mockAuthService.demoLogin).toHaveBeenCalledWith('trader-1');
    expect(closeSpy).toHaveBeenCalled();
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/app']);
  });

  it('should switch to forgot password mode and prefill email from login form', () => {
    component.loginForm.controls.usernameOrEmail.setValue('user@example.com');

    component.openForgotPassword();

    expect(component.currentAuthStatus()).toBe(AuthStatus.ForgotPassword);
    expect(component.forgotPasswordForm.controls.email.value).toBe('user@example.com');
  });

  it('should block forgot password OTP for demo accounts and show notice', () => {
    component.switchMode(AuthStatus.ForgotPassword);
    component.forgotPasswordForm.controls.email.setValue('trader1@demo.tradesim.app');

    component.sendForgotPasswordOtp();

    expect(mockAuthService.requestOtp).not.toHaveBeenCalled();
    expect(component.isForgotOtpSent()).toBe(false);
    expect(component.forgotPasswordNotice()).toContain('demo accounts');
    expect(mockToast.danger).toHaveBeenCalled();
  });

  it('should send OTP and reset password for a real email account', () => {
    component.switchMode(AuthStatus.ForgotPassword);
    component.forgotPasswordForm.controls.email.setValue('sid@example.com');

    component.sendForgotPasswordOtp();

    expect(mockAuthService.requestOtp).toHaveBeenCalledWith({
      email: 'sid@example.com',
      purpose: OtpPurpose.FORGOT_PASSWORD
    });
    expect(component.isForgotOtpSent()).toBe(true);
    expect(component.forgotPasswordForm.controls.otp.enabled).toBe(true);

    component.forgotPasswordForm.patchValue({
      otp: '123456',
      password: 'NewPassword@1',
      confirmPassword: 'NewPassword@1'
    });

    component.forgotPasswordSubmit();

    expect(mockAuthService.resetPassword).toHaveBeenCalledWith({
      email: 'sid@example.com',
      otp: '123456',
      newPassword: 'NewPassword@1'
    });
    expect(component.currentAuthStatus()).toBe(AuthStatus.Login);
    expect(component.loginForm.controls.usernameOrEmail.value).toBe('sid@example.com');
    expect(mockToast.success).toHaveBeenCalledWith('Password reset successfully. Please log in.');
  });
});