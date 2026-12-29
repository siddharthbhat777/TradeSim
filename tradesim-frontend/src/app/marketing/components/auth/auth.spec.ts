import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Auth } from './auth';
import { AuthService } from '../../../services/auth/auth-service';
import { ForexService } from '../../../services/forex/forex-service';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { AuthStatus, OtpPurpose } from '../../../constants/auth';
import { ReactiveFormsModule } from '@angular/forms';
import { of } from 'rxjs';

describe('Auth', () => {
  let component: Auth;
  let fixture: ComponentFixture<Auth>;

  const mockAuthService = {
    showAuthDialog: signal({ show: true, status: AuthStatus.Login }),
    loginUser: vi.fn(),
    registerUser: vi.fn(),
    reactivateAccount: vi.fn(),
    requestOtp: vi.fn().mockReturnValue(of(void 0)),
    resetPassword: vi.fn().mockReturnValue(of(void 0))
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
    mockAuthService.requestOtp.mockReturnValue(of(void 0));
    mockAuthService.resetPassword.mockReturnValue(of(void 0));

    await TestBed.configureTestingModule({
      imports: [Auth, ReactiveFormsModule],
      providers: [
        { provide: AuthService, useValue: mockAuthService },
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