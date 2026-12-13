import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { AbstractControl, FormBuilder, FormsModule, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { of, Subscription, timer } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Card } from '../../../../shared/components/card/card';
import { Table, TableColumn, TableCellDirective } from '../../../../shared/components/table/table';
import { Badge } from '../../../../shared/components/badge/badge';
import { Button } from '../../../../shared/components/button/button';
import { CustomInput } from '../../../../shared/components/input/input';
import { InputDirective } from '../../../../shared/directives/input';
import { Drawer } from '../../../../shared/components/drawer/drawer';
import { Toggle } from '../../../../shared/components/toggle/toggle';
import { SegmentedControl, SegmentOption } from '../../../../shared/components/segmented-control/segmented-control';
import { Dropdown, DropdownOption } from '../../../../shared/components/dropdown/dropdown';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { AuthService } from '../../../../services/auth/auth-service';
import { CompanyService } from '../../../../services/company/company-service';
import { ForexService } from '../../../../services/forex/forex-service';
import { OtpPurpose } from '../../../../constants/auth';
import { CompanyResponse } from '../../../../models/company';
import { CountryNamePipe } from '../../../../shared/pipes/country-name-pipe';

const PASSWORD_REGEX = /^(?=.*[A-Z])(?=.*[0-9])(?=.*[!@#$%^&*]).{8,}$/;

const matchPasswordValidator = (control: AbstractControl): ValidationErrors | null => {
  const parent = control.parent;
  if (!parent) return null;
  const password = parent.get('password')?.value;
  if (!control.value || password === control.value) return null;
  return { passwordMismatch: true };
};

@Component({
  selector: 'app-companies',
  imports: [
    ReactiveFormsModule,
    FormsModule,
    Card,
    Table,
    TableCellDirective,
    Badge,
    Button,
    CustomInput,
    InputDirective,
    Drawer,
    Toggle,
    SegmentedControl,
    Dropdown,
    CountryNamePipe
  ],
  templateUrl: './companies.html',
  styleUrl: './companies.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Companies implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly companyService = inject(CompanyService);
  private readonly authService = inject(AuthService);
  private readonly forexService = inject(ForexService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly countryNamePipe = new CountryNamePipe();

  readonly allCompanies = signal<CompanyResponse[]>([]);
  readonly isLoading = signal(true);

  readonly searchQuery = signal('');
  readonly statusFilter = signal<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  readonly filterCountry = signal<string | null>(null);

  readonly showDrawer = signal(false);
  readonly isOnboarding = signal(false);
  readonly isSubmitting = signal(false);
  readonly isSendingOtp = signal(false);
  readonly isOtpSent = signal(false);
  readonly isOtpExpired = signal(true);
  readonly otpTimeRemaining = signal(0);
  readonly isResolvingCurrency = signal(false);
  readonly needsBaseCurrencySelection = signal(false);
  readonly supportedCurrencies = signal<string[]>([]);

  private otpTimerSub?: Subscription;
  private currencyResolutionSub?: Subscription;

  readonly statusOptions: SegmentOption<'ALL' | 'ACTIVE' | 'INACTIVE'>[] = [
    { label: 'All', value: 'ALL' },
    { label: 'Active', value: 'ACTIVE' },
    { label: 'Inactive', value: 'INACTIVE' }
  ];

  readonly countryOptions = computed<DropdownOption<string | null>[]>(() => {
    const uniqueCountries = Array.from(new Set(this.allCompanies().map(company => company.country).filter(Boolean))).sort();

    return [
      { label: 'All Countries', value: null },
      ...uniqueCountries.map(code => ({
        label: this.countryNamePipe.transform(code, true),
        value: code
      }))
    ];
  });

  readonly allCountryOptions = computed<DropdownOption<string>[]>(() =>
    this.forexService.countries().map(country => ({
      label: `${country.name} (${country.code})`,
      value: country.code
    }))
  );

  readonly supportedCurrencyOptions = computed<DropdownOption<string>[]>(() =>
    this.supportedCurrencies().map(code => ({ label: code, value: code }))
  );

  readonly columns = signal<TableColumn<CompanyResponse>[]>([
    { key: 'code', header: 'Code' },
    { key: 'name', header: 'Company Name' },
    { key: 'country', header: 'Country' },
    { key: 'status', header: 'Status' }
  ]);

  readonly companyForm = this.fb.nonNullable.group({
    name: ['', Validators.required],
    code: ['', [Validators.required, Validators.pattern(/^[a-zA-Z0-9]+$/)]],
    country: ['', [Validators.required, Validators.pattern(/^[a-zA-Z]{2}$/)]]
  });

  readonly repForm = this.fb.nonNullable.group({
    fullName: ['', Validators.required],
    username: ['', Validators.required],
    linkedBankName: ['', Validators.required],
    password: ['', [Validators.required, Validators.pattern(PASSWORD_REGEX)]],
    confirmPassword: ['', [Validators.required, matchPasswordValidator]],
    countryCode: ['', [Validators.required, Validators.pattern(/^[a-zA-Z]{2}$/)]],
    baseCurrency: [''],
    email: ['', [Validators.required, Validators.email]],
    otp: [{ value: '', disabled: true }, [Validators.required, Validators.minLength(6), Validators.maxLength(6), Validators.pattern(/^[0-9]{6}$/)]]
  });

  readonly filteredCompanies = computed(() => {
    let filtered = this.allCompanies();
    const query = this.searchQuery().toLowerCase().trim();
    const status = this.statusFilter();
    const country = this.filterCountry();

    if (query) {
      filtered = filtered.filter(company =>
        company.name.toLowerCase().includes(query) ||
        company.code.toLowerCase().includes(query)
      );
    }

    if (status !== 'ALL') {
      filtered = filtered.filter(company => company.status === status);
    }

    if (country) {
      filtered = filtered.filter(company => company.country === country);
    }

    return filtered;
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.otpTimerSub?.unsubscribe();
      this.currencyResolutionSub?.unsubscribe();
    });

    this.repForm.controls.password.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.repForm.controls.confirmPassword.updateValueAndValidity({ emitEvent: false });
    });

    this.repForm.controls.countryCode.valueChanges.pipe(takeUntilDestroyed()).subscribe(countryCode => {
      if (this.showDrawer() && this.isOnboarding()) {
        if (countryCode) {
          this.resolveCurrencyForCountry(countryCode);
        } else {
          this.currencyResolutionSub?.unsubscribe();
          this.needsBaseCurrencySelection.set(false);
          this.repForm.controls.baseCurrency.clearValidators();
          this.repForm.controls.baseCurrency.setValue('');
          this.repForm.controls.baseCurrency.updateValueAndValidity();
        }
      }
    });

    this.repForm.controls.email.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.isOtpSent()) {
        this.resetOtpState();
      }
    });
  }

  ngOnInit(): void {
    this.forexService.loadCountries();
    this.forexService.getSupportedCurrencies().pipe(
      catchError(() => of([]))
    ).subscribe(currencies => {
      this.supportedCurrencies.set([...currencies].sort((a, b) => a.localeCompare(b)));
    });
    this.loadCompanies();
  }

  loadCompanies(): void {
    this.isLoading.set(true);
    this.companyService.getCompanies().subscribe({
      next: (data) => {
        this.allCompanies.set(data);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
      }
    });
  }

  openCreationDrawer(): void {
    this.resetForms();
    this.isOnboarding.set(false);
    this.showDrawer.set(true);
  }

  closeDrawer(): void {
    this.showDrawer.set(false);
    this.resetForms();
  }

  onOnboardingToggle(enabled: boolean): void {
    this.isOnboarding.set(enabled);
    if (!enabled) {
      this.resetRepForm();
    }
  }

  confirmPasswordError(): string {
    const control = this.repForm.controls.confirmPassword;
    if (control.errors?.['required']) {
      return 'Please confirm the password.';
    }
    if (control.errors?.['passwordMismatch']) {
      return 'Passwords do not match.';
    }
    return '';
  }

  onOtpInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const sanitized = input.value.replace(/[^0-9]/g, '');
    if (input.value !== sanitized) {
      input.value = sanitized;
      this.repForm.controls.otp.setValue(sanitized);
    }
  }

  sendOtp(): void {
    if (this.repForm.controls.email.invalid) {
      this.repForm.controls.email.markAsTouched();
      return;
    }

    this.isSendingOtp.set(true);
    this.authService.requestOtp({ email: this.repForm.controls.email.value, purpose: OtpPurpose.REGISTRATION }).subscribe({
      next: () => {
        this.isSendingOtp.set(false);
        this.isOtpSent.set(true);
        this.repForm.controls.otp.enable();
        this.startOtpTimer();
        this.toast.success('Verification code sent to representative email.');
      },
      error: (error) => {
        this.isSendingOtp.set(false);
        const message = error instanceof HttpErrorResponse
          ? error.error?.message || 'Failed to send verification code.'
          : 'Failed to send verification code.';
        this.toast.danger(message);
      }
    });
  }

  formatTime(seconds: number): string {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  }

  submitForm(): void {
    if (this.companyForm.invalid) {
      this.companyForm.markAllAsTouched();
      if (this.isOnboarding()) {
        this.repForm.markAllAsTouched();
      }
      return;
    }

    if (this.isOnboarding()) {
      this.repForm.markAllAsTouched();

      if (!this.isOtpSent()) {
        this.toast.danger('Please verify the primary contact email address first.');
        return;
      }

      if (this.isOtpExpired()) {
        this.toast.danger('Verification code expired. Please request a new one.');
        return;
      }

      if (this.repForm.invalid) {
        return;
      }
    }

    this.isSubmitting.set(true);

    if (this.isOnboarding()) {
      const company = this.companyForm.getRawValue();
      const { confirmPassword, ...repRaw } = this.repForm.getRawValue();

      company.code = company.code.toUpperCase();
      company.country = company.country.toUpperCase();

      const representative = {
        ...repRaw,
        countryCode: repRaw.countryCode.toUpperCase(),
        baseCurrency: repRaw.baseCurrency ? repRaw.baseCurrency.toUpperCase() : ''
      };

      this.companyService.onboardCompany({ company, representative }).subscribe({
        next: () => {
          this.isSubmitting.set(false);
          this.toast.success('Company onboarded successfully.');
          this.closeDrawer();
          this.loadCompanies();
        },
        error: () => {
          this.isSubmitting.set(false);
        }
      });
    } else {
      const company = this.companyForm.getRawValue();
      company.code = company.code.toUpperCase();
      company.country = company.country.toUpperCase();

      this.companyService.createCompany(company).subscribe({
        next: () => {
          this.isSubmitting.set(false);
          this.toast.success('Company created successfully.');
          this.closeDrawer();
          this.loadCompanies();
        },
        error: () => {
          this.isSubmitting.set(false);
        }
      });
    }
  }

  goToDetails(company: CompanyResponse): void {
    this.router.navigate(['/app/admin/companies', company.id]);
  }

  private resolveCurrencyForCountry(countryCode: string): void {
    this.currencyResolutionSub?.unsubscribe();
    this.isResolvingCurrency.set(true);

    this.currencyResolutionSub = this.forexService.getCurrencyForCountry(countryCode).pipe(
      catchError(() => of(null))
    ).subscribe(res => {
      this.isResolvingCurrency.set(false);
      const supportedList = this.supportedCurrencies();

      let resolvedCurrency: string | null = null;
      if (res) {
        try {
          const parsed = typeof res === 'string' ? JSON.parse(res) : res;
          if (parsed && parsed.currency) {
            resolvedCurrency = parsed.currency;
          }
        } catch {
          resolvedCurrency = typeof res === 'string' ? res : null;
        }
      }

      if (resolvedCurrency && supportedList.includes(resolvedCurrency)) {
        this.needsBaseCurrencySelection.set(false);
        this.repForm.controls.baseCurrency.clearValidators();
        this.repForm.controls.baseCurrency.setValue(resolvedCurrency);
      } else {
        this.needsBaseCurrencySelection.set(true);
        this.repForm.controls.baseCurrency.setValidators([Validators.required]);
        this.repForm.controls.baseCurrency.setValue('');
      }
      this.repForm.controls.baseCurrency.updateValueAndValidity();
    });
  }

  private startOtpTimer(): void {
    this.otpTimerSub?.unsubscribe();
    this.isOtpExpired.set(false);
    this.otpTimeRemaining.set(120);

    const endTime = Date.now() + 120000;

    this.otpTimerSub = timer(0, 1000).subscribe(() => {
      const remaining = Math.max(0, Math.round((endTime - Date.now()) / 1000));
      this.otpTimeRemaining.set(remaining);

      if (remaining <= 0) {
        this.isOtpExpired.set(true);
        this.otpTimerSub?.unsubscribe();
      }
    });
  }

  private resetOtpState(): void {
    this.isOtpSent.set(false);
    this.isOtpExpired.set(true);
    this.otpTimeRemaining.set(0);
    this.otpTimerSub?.unsubscribe();
    this.repForm.controls.otp.setValue('');
    this.repForm.controls.otp.disable();
  }

  private resetRepForm(): void {
    this.currencyResolutionSub?.unsubscribe();
    this.repForm.reset();
    this.needsBaseCurrencySelection.set(false);
    this.isResolvingCurrency.set(false);
    this.repForm.controls.baseCurrency.clearValidators();
    this.repForm.controls.baseCurrency.setValue('');
    this.repForm.controls.baseCurrency.updateValueAndValidity();
    this.resetOtpState();
  }

  private resetForms(): void {
    this.companyForm.reset();
    this.resetRepForm();
  }
}