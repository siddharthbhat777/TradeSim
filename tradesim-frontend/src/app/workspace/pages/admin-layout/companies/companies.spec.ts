import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { Companies } from './companies';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { AuthService } from '../../../../services/auth/auth-service';
import { CompanyService } from '../../../../services/company/company-service';
import { ForexService } from '../../../../services/forex/forex-service';

describe('Companies', () => {
  let component: Companies;
  let fixture: ComponentFixture<Companies>;
  let companyServiceMock: any;
  let authServiceMock: any;
  let forexServiceMock: any;
  let toastServiceMock: any;

  beforeEach(async () => {
    companyServiceMock = {
      getCompanies: vi.fn().mockReturnValue(of([])),
      createCompany: vi.fn().mockReturnValue(of({})),
      onboardCompany: vi.fn().mockReturnValue(of({}))
    };

    authServiceMock = {
      requestOtp: vi.fn().mockReturnValue(of({}))
    };

    forexServiceMock = {
      countries: signal([
        { code: 'IN', name: 'India' },
        { code: 'MX', name: 'Mexico' }
      ]),
      loadCountries: vi.fn(),
      getSupportedCurrencies: vi.fn().mockReturnValue(of(['INR', 'USD'])),
      getCurrencyForCountry: vi.fn().mockImplementation((code: string) =>
        code === 'IN'
          ? of(JSON.stringify({ currency: 'INR', timezones: ['Asia/Kolkata'] }))
          : of(JSON.stringify({ currency: 'MXN', timezones: ['America/Mexico_City'] }))
      )
    };

    toastServiceMock = {
      success: vi.fn(),
      danger: vi.fn()
    };

    await TestBed.configureTestingModule({
      imports: [Companies],
      providers: [
        provideHttpClient(),
        provideRouter([]),
        { provide: CompanyService, useValue: companyServiceMock },
        { provide: AuthService, useValue: authServiceMock },
        { provide: ForexService, useValue: forexServiceMock },
        { provide: ToastService, useValue: toastServiceMock }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(Companies);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should auto-resolve supported base currency without showing dropdown', () => {
    component.openCreationDrawer();
    component.onOnboardingToggle(true);
    component.repForm.controls.countryCode.setValue('IN');

    expect(component.needsBaseCurrencySelection()).toBe(false);
    expect(component.repForm.controls.baseCurrency.value).toBe('INR');
  });

  it('should require base currency selection when country currency is unsupported', () => {
    component.openCreationDrawer();
    component.onOnboardingToggle(true);
    component.repForm.controls.countryCode.setValue('MX');

    expect(component.needsBaseCurrencySelection()).toBe(true);
    expect(component.repForm.controls.baseCurrency.invalid).toBe(true);
  });

  it('should validate password confirmation mismatch', () => {
    component.repForm.controls.password.setValue('Password@1');
    component.repForm.controls.confirmPassword.setValue('Different@1');

    expect(component.repForm.controls.confirmPassword.hasError('passwordMismatch')).toBe(true);

    component.repForm.controls.confirmPassword.setValue('Password@1');
    expect(component.repForm.controls.confirmPassword.hasError('passwordMismatch')).toBe(false);
  });

  it('should enable otp after sendOtp and submit onboarding payload without confirmPassword', () => {
    component.openCreationDrawer();
    component.onOnboardingToggle(true);

    component.companyForm.setValue({ name: 'Acme Corp', code: 'ACME', country: 'IN' });
    component.repForm.patchValue({
      fullName: 'John Doe',
      username: 'johndoe',
      linkedBankName: 'HDFC Bank',
      password: 'Password@1',
      confirmPassword: 'Password@1',
      countryCode: 'IN',
      email: 'john@acme.com'
    });

    expect(component.repForm.controls.otp.disabled).toBe(true);
    component.sendOtp();

    expect(component.isOtpSent()).toBe(true);
    expect(component.repForm.controls.otp.enabled).toBe(true);

    component.repForm.controls.otp.setValue('123456');
    component.submitForm();

    expect(companyServiceMock.onboardCompany).toHaveBeenCalledWith({
      company: { name: 'Acme Corp', code: 'ACME', country: 'IN' },
      representative: {
        fullName: 'John Doe',
        username: 'johndoe',
        linkedBankName: 'HDFC Bank',
        password: 'Password@1',
        countryCode: 'IN',
        baseCurrency: 'INR',
        email: 'john@acme.com',
        otp: '123456'
      }
    });
  });
});