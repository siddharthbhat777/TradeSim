import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal
} from '@angular/core';
import {
  AbstractControl,
  ReactiveFormsModule,
  FormsModule,
  FormBuilder,
  ValidationErrors,
  Validators
} from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { toSignal } from '@angular/core/rxjs-interop';
import { forkJoin, interval, Subscription, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { Card } from '../../../shared/components/card/card';
import { CustomInput, InputErrorMessages } from '../../../shared/components/input/input';
import { InputDirective } from '../../../shared/directives/input';
import { Button } from '../../../shared/components/button/button';
import { Modal } from '../../../shared/components/modal/modal';
import { FormatCurrencyPipe } from '../../../shared/pipes/format-currency-pipe';
import { CountryNamePipe } from '../../../shared/pipes/country-name-pipe';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { DialogService } from '../../../shared/components/dialog/dialog.service';
import { AuthService } from '../../../services/auth/auth-service';
import { UserService } from '../../../services/user/user-service';
import { TradingAccountService } from '../../../services/trading-account/trading-account-service';
import { ThemeService } from '../../../services/theme-service';
import { HasUnsavedChanges } from '../../../guards/unsaved-changes';
import {
  ResetPasswordRequest,
  SendOtpRequest,
  SettingsLockStatusResponse,
  UserProfile
} from '../../../models/user';
import { OtpPurpose, Role } from '../../../constants/auth';
import { SegmentedControl, SegmentOption } from '../../../shared/components/segmented-control/segmented-control';
import { InlineLoader } from '../../../shared/components/loaders/inline-loader/inline-loader';
import { Skeleton } from '../../../shared/components/loaders/skeleton/skeleton';
import { SimulationControls } from './simulation-controls/simulation-controls';

const PASSWORD_PATTERN = /^(?=.*[A-Z])(?=.*[0-9])(?=.*[!@#$%^&*]).{8,}$/;

function passwordsMatch(control: AbstractControl): ValidationErrors | null {
  return control.get('newPassword')?.value === control.get('confirmPassword')?.value
    ? null
    : { passwordMismatch: true };
}

@Component({
  selector: 'app-settings',
  imports: [
    ReactiveFormsModule,
    FormsModule,
    Card,
    CustomInput,
    InputDirective,
    Button,
    Modal,
    FormatCurrencyPipe,
    CountryNamePipe,
    SegmentedControl,
    InlineLoader,
    Skeleton,
    SimulationControls
  ],
  templateUrl: './settings.html',
  styleUrl: './settings.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Settings implements OnInit, OnDestroy, HasUnsavedChanges {
  private readonly fb = inject(FormBuilder);
  private readonly userService = inject(UserService);
  private readonly tradingAccountService = inject(TradingAccountService);
  private readonly authService = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(DialogService);
  private readonly themeService = inject(ThemeService);

  readonly profile = signal<UserProfile | null>(null);
  readonly baseCurrency = signal('INR');
  readonly isLoading = signal(true);
  readonly usernameCopied = signal(false);

  readonly baseCurrencyDisplay = computed(() => {
    const code = this.baseCurrency()?.trim().toUpperCase();
    if (!code) {
      return '--';
    }
    try {
      const displayNames = new Intl.DisplayNames(['en'], { type: 'currency' });
      const name = displayNames.of(code);
      return name && name.toUpperCase() !== code ? `${code} — ${name}` : code;
    } catch {
      return code;
    }
  });

  readonly settingsLock = signal<SettingsLockStatusResponse | null>(null);
  readonly isDemoModeActive = computed(() => this.settingsLock()?.demoModeActive ?? false);
  readonly isSettingsLocked = computed(() => this.isDemoModeActive() && !(this.settingsLock()?.unlocked ?? true));
  readonly unlockSecondsRemaining = signal(0);

  readonly showUnlockModal = signal(false);
  readonly unlockOtpSent = signal(false);
  readonly isSendingUnlockOtp = signal(false);
  readonly isVerifyingUnlockOtp = signal(false);
  readonly isLockingSettings = signal(false);
  readonly unlockOtpSecondsRemaining = signal(120);

  readonly isAdmin = computed(() => this.profile()?.role === Role.admin);

  readonly isSavingProfile = signal(false);
  readonly isSendingEmailOtp = signal(false);
  readonly isVerifyingEmail = signal(false);
  readonly emailOtpActive = signal(false);
  readonly emailSecondsRemaining = signal(120);

  readonly bankBalance = signal<number | null>(null);
  readonly showBalanceModal = signal(false);
  readonly isRevealingBalance = signal(false);

  readonly securityMode = signal<'standard' | 'forgot'>('standard');
  readonly isChangingPassword = signal(false);
  readonly isSendingForgotOtp = signal(false);
  readonly isResettingPassword = signal(false);
  readonly forgotOtpActive = signal(false);
  readonly forgotSecondsRemaining = signal(120);

  readonly showCurrentPassword = signal(false);
  readonly showNewPassword = signal(false);
  readonly showConfirmPassword = signal(false);
  readonly showForgotNewPassword = signal(false);
  readonly showForgotConfirmPassword = signal(false);
  readonly showBalancePassword = signal(false);
  readonly showDeactivatePassword = signal(false);

  readonly showDeactivateModal = signal(false);
  readonly isDeactivating = signal(false);

  readonly selectedTheme = signal<string>('SYSTEM');
  readonly isUpdatingTheme = signal(false);
  readonly themeOptions: SegmentOption<string>[] = [
    { label: 'System Default', value: 'SYSTEM' },
    { label: 'Light Mode', value: 'LIGHT' },
    { label: 'Dark Mode', value: 'DARK' }
  ];

  readonly commonErrorMessages: InputErrorMessages = {
    server: (err: unknown) => String(err)
  };

  readonly otpErrorMessages: InputErrorMessages = {
    pattern: 'Enter the six-digit OTP.',
    server: (err: unknown) => String(err)
  };

  readonly passwordErrorMessages: InputErrorMessages = {
    pattern: 'Use 8+ characters with uppercase, number, and special character.',
    server: (err: unknown) => String(err)
  };

  readonly profileForm = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.maxLength(100)]],
    linkedBankName: ['', [Validators.required, Validators.maxLength(100)]]
  });

  readonly emailForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    otp: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]]
  });

  readonly standardPasswordForm = this.fb.nonNullable.group(
    {
      currentPassword: ['', Validators.required],
      newPassword: ['', [Validators.required, Validators.pattern(PASSWORD_PATTERN)]],
      confirmPassword: ['', Validators.required]
    },
    { validators: passwordsMatch }
  );

  readonly forgotPasswordForm = this.fb.nonNullable.group(
    {
      otp: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
      newPassword: ['', [Validators.required, Validators.pattern(PASSWORD_PATTERN)]],
      confirmPassword: ['', Validators.required]
    },
    { validators: passwordsMatch }
  );

  readonly unlockForm = this.fb.nonNullable.group({
    otp: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]]
  });

  readonly balanceForm = this.fb.nonNullable.group({
    password: ['', Validators.required]
  });

  readonly deactivateForm = this.fb.nonNullable.group({
    password: ['', Validators.required]
  });

  readonly emailValue = toSignal(this.emailForm.controls.email.valueChanges, {
    initialValue: ''
  });

  readonly canRequestEmailVerification = computed(() => {
    return !this.isSettingsLocked()
      && !this.emailOtpActive()
      && this.emailForm.controls.email.valid
      && this.emailValue() !== this.profile()?.email;
  });

  private emailTimer?: Subscription;
  private forgotTimer?: Subscription;
  private unlockOtpTimer?: Subscription;
  private unlockWindowTimer?: Subscription;
  private copyResetTimer?: ReturnType<typeof setTimeout>;
  private hasInteractedWithTheme = false;

  hasUnsavedChanges(): boolean {
    if (this.isLoading() || this.isSettingsLocked()) {
      return false;
    }

    return this.profileForm.dirty
      || this.emailForm.dirty
      || this.emailOtpActive()
      || this.standardPasswordForm.dirty
      || this.forgotOtpActive()
      || this.forgotPasswordForm.dirty;
  }

  ngOnInit(): void {
    const userRole = this.authService.currentUser()?.role;
    const accountRequest = userRole === Role.admin
      ? of(null)
      : this.tradingAccountService.getTradingAccount().pipe(catchError(() => of(null)));

    forkJoin({
      profile: this.userService.getProfile(),
      account: accountRequest,
      lockStatus: this.userService.getSettingsLockStatus().pipe(catchError(() => of(null)))
    }).subscribe({
      next: ({ profile, account, lockStatus }) => {
        this.profile.set(profile);
        this.selectedTheme.set(profile.themePreference);
        this.themeService.setTheme(profile.themePreference);

        if (account) {
          this.baseCurrency.set(account.baseCurrency);
        }

        this.profileForm.reset({
          fullName: profile.fullName,
          linkedBankName: profile.linkedBankName
        });
        this.emailForm.reset({ email: profile.email, otp: '' });

        this.applyLockStatus(lockStatus);
        this.isLoading.set(false);
      },
      error: (error) => {
        this.isLoading.set(false);
        this.toast.danger(this.errorMessage(error));
      }
    });
  }

  ngOnDestroy(): void {
    this.emailTimer?.unsubscribe();
    this.forgotTimer?.unsubscribe();
    this.unlockOtpTimer?.unsubscribe();
    this.unlockWindowTimer?.unsubscribe();
    if (this.copyResetTimer) {
      clearTimeout(this.copyResetTimer);
    }
  }

  copyUsername(): void {
    const username = this.profile()?.username;
    if (!username || !navigator.clipboard) {
      return;
    }

    navigator.clipboard.writeText(username).then(() => {
      this.usernameCopied.set(true);
      this.toast.success('Username copied to clipboard.');
      if (this.copyResetTimer) {
        clearTimeout(this.copyResetTimer);
      }
      this.copyResetTimer = setTimeout(() => this.usernameCopied.set(false), 2000);
    }).catch(() => {
      this.toast.danger('Failed to copy username.');
    });
  }

  refreshSettingsLockStatus(): void {
    this.userService.getSettingsLockStatus().subscribe({
      next: (status) => this.applyLockStatus(status),
      error: () => {
      }
    });
  }

  openUnlockModal(): void {
    this.unlockOtpTimer?.unsubscribe();
    this.unlockOtpSent.set(false);
    this.unlockOtpSecondsRemaining.set(120);
    this.unlockForm.reset();
    this.showUnlockModal.set(true);
  }

  closeUnlockModal(): void {
    this.unlockOtpTimer?.unsubscribe();
    this.unlockOtpSent.set(false);
    this.unlockOtpSecondsRemaining.set(120);
    this.unlockForm.reset();
    this.showUnlockModal.set(false);
  }

  sendUnlockOtp(): void {
    this.isSendingUnlockOtp.set(true);

    this.userService.sendSettingsUnlockOtp().subscribe({
      next: () => {
        this.isSendingUnlockOtp.set(false);
        this.unlockOtpSent.set(true);
        this.startUnlockOtpTimer();
        this.toast.success('Verification OTP sent to your email.');
      },
      error: (error) => {
        this.isSendingUnlockOtp.set(false);
        this.toast.danger(this.errorMessage(error));
      }
    });
  }

  confirmUnlockSettings(): void {
    if (this.unlockForm.invalid) {
      this.unlockForm.markAllAsTouched();
      return;
    }

    this.isVerifyingUnlockOtp.set(true);

    this.userService.unlockSettings({ otp: this.unlockForm.controls.otp.value }).subscribe({
      next: (status) => {
        this.isVerifyingUnlockOtp.set(false);
        this.closeUnlockModal();
        this.applyLockStatus(status);
        this.toast.success('Settings unlocked for editing.');
      },
      error: (error) => {
        this.isVerifyingUnlockOtp.set(false);
        this.setServerError(this.unlockForm.controls.otp, this.errorMessage(error));
      }
    });
  }

  lockSettingsNow(): void {
    this.isLockingSettings.set(true);

    this.userService.lockSettings().subscribe({
      next: (status) => {
        this.isLockingSettings.set(false);
        this.applyLockStatus(status);
        this.toast.info('Settings locked under Demo Mode protection.');
      },
      error: (error) => {
        this.isLockingSettings.set(false);
        this.toast.danger(this.errorMessage(error));
      }
    });
  }

  formatDuration(totalSeconds: number): string {
    const safe = Math.max(0, totalSeconds);
    const minutes = Math.floor(safe / 60);
    const seconds = safe % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }

  markThemeInteraction(): void {
    this.hasInteractedWithTheme = true;
  }

  saveProfile(): void {
    if (this.isSettingsLocked()) {
      return;
    }

    if (this.profileForm.invalid || this.profileForm.pristine) {
      this.profileForm.markAllAsTouched();
      return;
    }

    this.isSavingProfile.set(true);

    this.userService.updateProfile(this.profileForm.getRawValue()).subscribe({
      next: (profile) => {
        this.profile.set(profile);
        this.profileForm.reset({
          fullName: profile.fullName,
          linkedBankName: profile.linkedBankName
        });
        this.isSavingProfile.set(false);
        this.toast.success('Profile changes saved.');
      },
      error: (error) => {
        this.isSavingProfile.set(false);
        this.toast.danger(this.errorMessage(error));
      }
    });
  }

  updateTheme(newTheme: string): void {
    const currentProfileTheme = this.profile()?.themePreference;

    if (!this.hasInteractedWithTheme) {
      if (newTheme !== currentProfileTheme && currentProfileTheme) {
        this.selectedTheme.set('');
        setTimeout(() => this.selectedTheme.set(currentProfileTheme));
      }
      return;
    }

    if (!currentProfileTheme || newTheme === currentProfileTheme) {
      return;
    }

    this.selectedTheme.set(newTheme);
    this.isUpdatingTheme.set(true);

    this.userService.updateTheme(newTheme).subscribe({
      next: (profile) => {
        this.profile.set(profile);
        this.themeService.setTheme(newTheme);
        this.isUpdatingTheme.set(false);
        this.toast.success('Theme preference updated.');
      },
      error: (error) => {
        this.selectedTheme.set(currentProfileTheme);
        this.isUpdatingTheme.set(false);
        this.toast.danger(this.errorMessage(error));
      }
    });
  }

  requestEmailOtp(): void {
    if (!this.canRequestEmailVerification()) {
      return;
    }

    this.isSendingEmailOtp.set(true);

    this.userService.initiateEmailChange({ newEmail: this.emailForm.controls.email.value }).subscribe({
      next: () => {
        this.emailOtpActive.set(true);
        this.emailForm.controls.email.disable();
        this.startEmailTimer();
        this.isSendingEmailOtp.set(false);
        this.toast.success('OTP has been sent to your new email address.');
      },
      error: (error) => {
        this.isSendingEmailOtp.set(false);
        this.setServerError(this.emailForm.controls.email, this.errorMessage(error));
      }
    });
  }

  confirmEmailChange(): void {
    if (this.isSettingsLocked()) {
      return;
    }

    if (this.emailForm.controls.otp.invalid) {
      this.emailForm.controls.otp.markAsTouched();
      return;
    }

    this.isVerifyingEmail.set(true);

    this.userService.verifyEmailChange({
      newEmail: this.emailForm.getRawValue().email,
      otp: this.emailForm.getRawValue().otp
    }).subscribe({
      next: (profile) => {
        this.profile.set(profile);
        this.cancelEmailChange(false);
        this.isVerifyingEmail.set(false);
        this.toast.success('Email address verified and updated.');
      },
      error: (error) => {
        this.isVerifyingEmail.set(false);
        this.setServerError(this.emailForm.controls.otp, this.errorMessage(error));
      }
    });
  }

  cancelEmailChange(showToast = true): void {
    this.emailTimer?.unsubscribe();
    this.emailOtpActive.set(false);
    this.emailSecondsRemaining.set(120);
    if (!this.isSettingsLocked()) {
      this.emailForm.controls.email.enable();
    }
    this.emailForm.reset({ email: this.profile()?.email ?? '', otp: '' });

    if (showToast) {
      this.toast.info('Email change cancelled.');
    }
  }

  openBalanceModal(): void {
    this.balanceForm.reset();
    this.showBalancePassword.set(false);
    this.showBalanceModal.set(true);
  }

  closeBalanceModal(): void {
    this.balanceForm.reset();
    this.showBalancePassword.set(false);
    this.showBalanceModal.set(false);
  }

  revealBalance(): void {
    if (this.balanceForm.invalid) {
      this.balanceForm.markAllAsTouched();
      return;
    }

    this.isRevealingBalance.set(true);

    this.userService.revealBankBalance({ password: this.balanceForm.controls.password.value }).subscribe({
      next: ({ bankBalance }) => {
        this.bankBalance.set(bankBalance);
        this.closeBalanceModal();
        this.isRevealingBalance.set(false);
      },
      error: (error) => {
        this.isRevealingBalance.set(false);
        this.setServerError(this.balanceForm.controls.password, this.errorMessage(error));
      }
    });
  }

  openForgotPassword(): void {
    if (this.isSettingsLocked()) {
      return;
    }
    this.securityMode.set('forgot');
    this.standardPasswordForm.reset();
    this.resetPasswordVisibility();
  }

  returnToStandardPassword(): void {
    this.forgotTimer?.unsubscribe();
    this.forgotOtpActive.set(false);
    this.forgotSecondsRemaining.set(120);
    this.forgotPasswordForm.reset();
    this.resetPasswordVisibility();
    this.securityMode.set('standard');
  }

  changePassword(): void {
    if (this.isSettingsLocked()) {
      return;
    }

    if (this.standardPasswordForm.invalid) {
      this.standardPasswordForm.markAllAsTouched();
      return;
    }
    this.isChangingPassword.set(true);

    this.userService.changePassword(this.standardPasswordForm.getRawValue()).subscribe({
      next: () => {
        this.standardPasswordForm.reset();
        this.resetPasswordVisibility();
        this.isChangingPassword.set(false);
        this.toast.success('Password updated successfully.');
      },
      error: (error) => {
        this.isChangingPassword.set(false);
        this.setServerError(
          this.standardPasswordForm.controls.currentPassword,
          this.errorMessage(error)
        );
      }
    });
  }

  sendForgotPasswordOtp(): void {
    if (this.isSettingsLocked()) {
      return;
    }

    const email = this.profile()?.email;
    if (!email) return;

    this.isSendingForgotOtp.set(true);

    const otpRequest: SendOtpRequest = {
      email,
      purpose: OtpPurpose.FORGOT_PASSWORD
    };

    this.authService.requestOtp(otpRequest).subscribe({
      next: () => {
        this.forgotOtpActive.set(true);
        this.startForgotTimer();
        this.isSendingForgotOtp.set(false);
        this.toast.success('OTP has been sent to your email.');
      },
      error: (error) => {
        this.isSendingForgotOtp.set(false);
        this.toast.danger(this.errorMessage(error));
      }
    });
  }

  resetPassword(): void {
    if (this.isSettingsLocked()) {
      return;
    }

    if (this.forgotPasswordForm.invalid || !this.profile()?.email) {
      this.forgotPasswordForm.markAllAsTouched();
      return;
    }

    const { otp, newPassword } = this.forgotPasswordForm.getRawValue();
    this.isResettingPassword.set(true);

    const resetPasswordRequest: ResetPasswordRequest = {
      email: this.profile()!.email,
      otp,
      newPassword
    };

    this.authService.resetPassword(resetPasswordRequest).subscribe({
      next: () => {
        this.forgotTimer?.unsubscribe();
        this.forgotOtpActive.set(false);
        this.forgotPasswordForm.reset();
        this.resetPasswordVisibility();
        this.isResettingPassword.set(false);
        this.toast.success('Password reset successfully.');
        this.securityMode.set('standard');
      },
      error: (error) => {
        this.isResettingPassword.set(false);
        this.setServerError(this.forgotPasswordForm.controls.otp, this.errorMessage(error));
      }
    });
  }

  requestDeactivation(): void {
    if (this.isSettingsLocked()) {
      return;
    }

    this.dialog.open({
      title: 'Deactivate your account?',
      message: 'This cancels open orders and logs you out immediately.',
      primaryLabel: 'Proceed',
      secondaryLabel: 'Cancel',
      primaryVariant: 'danger',
      isBlocking: true,
      onPrimary: () => {
        this.deactivateForm.reset();
        this.showDeactivatePassword.set(false);
        this.showDeactivateModal.set(true);
      }
    });
  }

  closeDeactivateModal(): void {
    this.deactivateForm.reset();
    this.showDeactivatePassword.set(false);
    this.showDeactivateModal.set(false);
  }

  deactivateAccount(): void {
    if (this.isSettingsLocked()) {
      return;
    }

    if (this.deactivateForm.invalid) {
      this.deactivateForm.markAllAsTouched();
      return;
    }

    this.isDeactivating.set(true);

    this.authService.deactivateAccount(this.deactivateForm.controls.password.value).subscribe({
      next: () => {
        this.closeDeactivateModal();
        this.authService.clearSession();
      },
      error: (error) => {
        this.isDeactivating.set(false);
        this.setServerError(this.deactivateForm.controls.password, this.errorMessage(error));
      }
    });
  }

  clearServerError(control: AbstractControl): void {
    if (!control.errors?.['server']) return;

    const errors = { ...control.errors };
    delete errors['server'];
    control.setErrors(Object.keys(errors).length ? errors : null);
  }

  private resetPasswordVisibility(): void {
    this.showCurrentPassword.set(false);
    this.showNewPassword.set(false);
    this.showConfirmPassword.set(false);
    this.showForgotNewPassword.set(false);
    this.showForgotConfirmPassword.set(false);
  }

  private applyLockStatus(status: SettingsLockStatusResponse | null): void {
    this.settingsLock.set(status);
    this.unlockWindowTimer?.unsubscribe();

    if (status?.demoModeActive && status.unlocked && status.remainingSeconds > 0) {
      this.startUnlockWindowTimer(status.remainingSeconds);
    } else {
      this.unlockSecondsRemaining.set(0);
    }

    this.syncFormLockState();
  }

  private syncFormLockState(): void {
    if (this.isSettingsLocked()) {
      if (this.emailOtpActive()) {
        this.cancelEmailChange(false);
      }
      if (this.securityMode() === 'forgot') {
        this.returnToStandardPassword();
      }
      if (this.showDeactivateModal()) {
        this.closeDeactivateModal();
      }

      this.resetPasswordVisibility();
      this.profileForm.disable({ emitEvent: false });
      this.emailForm.disable({ emitEvent: false });
      this.standardPasswordForm.disable({ emitEvent: false });
      this.forgotPasswordForm.disable({ emitEvent: false });
      return;
    }

    this.profileForm.enable({ emitEvent: false });
    if (!this.emailOtpActive()) {
      this.emailForm.controls.email.enable({ emitEvent: false });
    }
    this.emailForm.controls.otp.enable({ emitEvent: false });
    this.standardPasswordForm.enable({ emitEvent: false });
    this.forgotPasswordForm.enable({ emitEvent: false });
  }

  private startUnlockWindowTimer(initialSeconds: number): void {
    this.unlockWindowTimer?.unsubscribe();
    this.unlockSecondsRemaining.set(initialSeconds);

    this.unlockWindowTimer = interval(1000).subscribe(() => {
      const remaining = this.unlockSecondsRemaining() - 1;

      if (remaining <= 0) {
        this.unlockWindowTimer?.unsubscribe();
        this.unlockSecondsRemaining.set(0);
        this.settingsLock.set({
          demoModeActive: true,
          unlocked: false,
          unlockedUntil: null,
          remainingSeconds: 0
        });
        this.syncFormLockState();
        this.toast.info('Demo Mode protection re-engaged. Settings are now locked.');
        return;
      }

      this.unlockSecondsRemaining.set(remaining);
    });
  }

  private startUnlockOtpTimer(): void {
    this.unlockOtpTimer?.unsubscribe();
    this.unlockOtpSecondsRemaining.set(120);

    this.unlockOtpTimer = interval(1000).subscribe(() => {
      const remaining = this.unlockOtpSecondsRemaining() - 1;

      if (remaining <= 0) {
        this.unlockOtpTimer?.unsubscribe();
        this.unlockOtpSent.set(false);
        this.unlockForm.reset();
        this.toast.warning('OTP expired. Request a new verification code.');
        return;
      }

      this.unlockOtpSecondsRemaining.set(remaining);
    });
  }

  private setServerError(control: AbstractControl, message: string): void {
    control.setErrors({ ...(control.errors ?? {}), server: message });
    control.markAsTouched();
  }

  private errorMessage(error: unknown): string {
    const httpError = error as HttpErrorResponse;
    return httpError.error?.message ?? 'Something went wrong. Please try again.';
  }

  private startEmailTimer(): void {
    this.emailTimer?.unsubscribe();
    this.emailSecondsRemaining.set(120);

    this.emailTimer = interval(1000).subscribe(() => {
      const remaining = this.emailSecondsRemaining() - 1;

      if (remaining <= 0) {
        this.cancelEmailChange(false);
        this.toast.warning('OTP expired. Request a new verification code.');
        return;
      }

      this.emailSecondsRemaining.set(remaining);
    });
  }

  private startForgotTimer(): void {
    this.forgotTimer?.unsubscribe();
    this.forgotSecondsRemaining.set(120);

    this.forgotTimer = interval(1000).subscribe(() => {
      const remaining = this.forgotSecondsRemaining() - 1;

      if (remaining <= 0) {
        this.forgotTimer?.unsubscribe();
        this.forgotOtpActive.set(false);
        this.forgotPasswordForm.reset();
        this.resetPasswordVisibility();
        this.toast.warning('OTP expired. Request a new code.');
        return;
      }

      this.forgotSecondsRemaining.set(remaining);
    });
  }
}