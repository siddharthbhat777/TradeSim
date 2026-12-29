import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, linkedSignal, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { WalletService } from '../../../services/wallet/wallet-service';
import { ForexService } from '../../../services/forex/forex-service';
import { TradingAccountService } from '../../../services/trading-account/trading-account-service';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { DialogService } from '../../../shared/components/dialog/dialog.service';
import { SegmentedControl, SegmentOption } from '../../../shared/components/segmented-control/segmented-control';
import { CustomInput } from '../../../shared/components/input/input';
import { InputDirective } from '../../../shared/directives/input';
import { Dropdown, DropdownOption } from '../../../shared/components/dropdown/dropdown';
import { Button } from '../../../shared/components/button/button';
import { Alert } from '../../../shared/components/alert/alert';
import { InlineLoader } from '../../../shared/components/loaders/inline-loader/inline-loader';
import { FormatCurrencyPipe } from '../../../shared/pipes/format-currency-pipe';

export type FundManagerMode = 'deposit' | 'convert';

@Component({
  selector: 'app-fund-manager',
  imports: [
    FormsModule,
    SegmentedControl,
    CustomInput,
    InputDirective,
    Dropdown,
    Button,
    Alert,
    InlineLoader,
    FormatCurrencyPipe
  ],
  templateUrl: './fund-manager.html',
  styleUrl: './fund-manager.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FundManager implements OnInit {
  private readonly walletService = inject(WalletService);
  private readonly forexService = inject(ForexService);
  private readonly tradingAccountService = inject(TradingAccountService);
  private readonly toastService = inject(ToastService);
  private readonly dialogService = inject(DialogService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly formatCurrencyPipe = new FormatCurrencyPipe();

  readonly initialMode = input<FundManagerMode>('deposit');
  readonly defaultTargetCurrency = input<string | null>(null);
  readonly showHeader = input<boolean>(true);

  readonly completed = output<void>();
  readonly modeChange = output<FundManagerMode>();

  readonly activeMode = linkedSignal(() => this.initialMode());
  readonly isSubmitting = signal<boolean>(false);
  readonly isLoadingRate = signal<boolean>(false);

  readonly depositAmount = signal<number | null>(null);

  readonly wallet = this.walletService.wallet;
  readonly baseCurrency = computed(() => this.tradingAccountService.tradingAccount()?.baseCurrency || 'INR');

  readonly sourceCurrency = linkedSignal(() => this.baseCurrency());
  readonly targetCurrency = linkedSignal(() => this.defaultTargetCurrency() ?? (this.baseCurrency() === 'USD' ? 'INR' : 'USD'));
  readonly convertAmount = signal<number | null>(null);
  readonly currentRate = signal<number | null>(null);
  readonly supportedCurrencies = signal<string[]>([]);
  readonly isMobile = signal<boolean>(false);

  readonly modeOptions = computed<SegmentOption<FundManagerMode>[]>(() => [
    { label: this.isMobile() ? 'Deposit' : 'Deposit Cash', value: 'deposit' },
    { label: this.isMobile() ? 'Convert' : 'Convert Currency', value: 'convert' }
  ]);

  readonly quickDepositAmounts = [5000, 10000, 25000, 50000, 100000];

  readonly isMultiCurrencyApproved = computed(() => {
    return this.wallet()?.multiCurrencyStatus === 'APPROVED';
  });

  readonly baseBucket = computed(() => {
    const buckets = this.wallet()?.buckets ?? [];
    return buckets.find(bucket => bucket.currency === this.baseCurrency()) ?? null;
  });

  readonly activeSourceBucket = computed(() => {
    const buckets = this.wallet()?.buckets ?? [];
    return buckets.find(bucket => bucket.currency === this.sourceCurrency()) ?? null;
  });

  readonly activeTargetBucket = computed(() => {
    const buckets = this.wallet()?.buckets ?? [];
    return buckets.find(bucket => bucket.currency === this.targetCurrency()) ?? null;
  });

  readonly sourceCurrencyOptions = computed<DropdownOption<string>[]>(() => {
    const supported = this.supportedCurrencies();
    const buckets = this.wallet()?.buckets ?? [];

    return supported.map(code => {
      const bucket = buckets.find(item => item.currency === code);
      return {
        label: code,
        value: code,
        availableBalance: bucket ? bucket.availableBalance : 0
      };
    });
  });

  readonly targetCurrencyOptions = computed<DropdownOption<string>[]>(() => {
    const supported = this.supportedCurrencies();
    const currentSource = this.sourceCurrency();
    const buckets = this.wallet()?.buckets ?? [];

    return supported
      .filter(code => code !== currentSource)
      .map(code => {
        const bucket = buckets.find(item => item.currency === code);
        return {
          label: code,
          value: code,
          availableBalance: bucket ? bucket.availableBalance : 0
        };
      });
  });

  readonly amountExceedsError = computed<string>(() => {
    if (this.activeMode() !== 'convert') return '';
    const amount = this.convertAmount();
    if (amount === null || amount <= 0) return '';
    const available = this.activeSourceBucket()?.availableBalance ?? 0;
    return amount > available ? 'Amount exceeds available balance.' : '';
  });

  readonly estimatedTargetAmount = computed<number>(() => {
    const amount = this.convertAmount();
    const rate = this.currentRate();
    if (!amount || amount <= 0 || !rate) return 0;
    return amount * rate;
  });

  readonly estimatedFxFee = computed<number>(() => {
    const amount = this.convertAmount();
    if (!amount || amount <= 0) return 0;
    return amount * 0.01;
  });

  constructor() {
    effect((onCleanup) => {
      const source = this.sourceCurrency();
      const target = this.targetCurrency();
      if (!source || !target || source === target) {
        return;
      }

      this.isLoadingRate.set(true);
      const subscription = this.forexService.getExchangeRate(source, target).subscribe({
        next: (rate) => {
          this.currentRate.set(rate);
          this.isLoadingRate.set(false);
        },
        error: () => {
          this.currentRate.set(null);
          this.isLoadingRate.set(false);
        }
      });

      onCleanup(() => subscription.unsubscribe());
    });
  }

  ngOnInit(): void {
    if (!this.tradingAccountService.tradingAccount()) {
      this.tradingAccountService.loadTradingAccount();
    }
    if (!this.wallet()) {
      this.walletService.loadWallet();
    }
    this.fetchSupportedCurrencies();

    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mediaQueryList = window.matchMedia('(max-width: 640px)');
      this.isMobile.set(mediaQueryList.matches);
      const listener = (event: MediaQueryListEvent) => this.isMobile.set(event.matches);
      mediaQueryList.addEventListener('change', listener);
      this.destroyRef.onDestroy(() => mediaQueryList.removeEventListener('change', listener));
    }
  }

  setMode(mode: FundManagerMode): void {
    this.activeMode.set(mode);
    this.modeChange.emit(mode);
  }

  addDepositPreset(amount: number): void {
    const current = this.depositAmount() ?? 0;
    this.depositAmount.set(current + amount);
  }

  setFullSourceBalance(): void {
    const available = this.activeSourceBucket()?.availableBalance ?? 0;
    this.convertAmount.set(available > 0 ? available : null);
  }

  swapCurrencies(): void {
    const prevSource = this.sourceCurrency();
    const prevTarget = this.targetCurrency();
    this.sourceCurrency.set(prevTarget);
    this.targetCurrency.set(prevSource);
  }

  private fetchSupportedCurrencies(): void {
    this.forexService.getSupportedCurrencies().subscribe({
      next: (currencies) => {
        this.supportedCurrencies.set(currencies);
        if (!currencies.includes(this.targetCurrency()) && currencies.length > 0) {
          const fallback = currencies.find(code => code !== this.sourceCurrency()) || currencies[0];
          this.targetCurrency.set(fallback);
        }
      },
      error: () => {
        this.supportedCurrencies.set(['INR', 'USD', 'EUR', 'GBP', 'JPY']);
      }
    });
  }

  submitDeposit(): void {
    const amount = this.depositAmount();
    if (!amount || amount <= 0 || this.isSubmitting()) return;

    const currency = this.baseCurrency();
    const currentBalance = this.baseBucket()?.balance ?? 0;
    const projectedBalance = currentBalance + amount;

    const formattedDeposit = this.formatCurrencyPipe.transform(amount, currency, 'currency', 2);
    const formattedCurrent = this.formatCurrencyPipe.transform(currentBalance, currency, 'currency', 2);
    const formattedProjected = this.formatCurrencyPipe.transform(projectedBalance, currency, 'currency', 2);

    const messageHtml = `
      <div class="dialog-receipt">
        <p class="dialog-receipt__intro">
          Confirm depositing <strong class="is-success">${formattedDeposit}</strong> from your linked bank into your base wallet?
        </p>
        <div class="dialog-receipt__card">
          <div class="dialog-receipt__row">
            <span>Current Wallet Total</span>
            <span class="dialog-receipt__value">${formattedCurrent}</span>
          </div>
          <div class="dialog-receipt__row">
            <span>Deposit Amount</span>
            <span class="dialog-receipt__value dialog-receipt__value--success">+${formattedDeposit}</span>
          </div>
          <div class="dialog-receipt__divider"></div>
          <div class="dialog-receipt__row dialog-receipt__row--total">
            <span>New Wallet Total</span>
            <span class="dialog-receipt__value dialog-receipt__value--primary">${formattedProjected}</span>
          </div>
        </div>
      </div>
    `;

    this.dialogService.open({
      title: 'Confirm Cash Deposit',
      messageHtml,
      primaryLabel: 'Confirm Deposit',
      secondaryLabel: 'Cancel',
      primaryVariant: 'primary',
      isBlocking: true,
      onPrimary: () => this.executeDeposit(amount)
    });
  }

  private executeDeposit(amount: number): void {
    this.isSubmitting.set(true);
    this.walletService.deposit({ amount }).subscribe({
      next: () => {
        const formatted = this.formatCurrencyPipe.transform(amount, this.baseCurrency(), 'currency', 2);
        this.toastService.success(`Successfully deposited ${formatted}`);
        this.walletService.loadWallet();
        this.depositAmount.set(null);
        this.isSubmitting.set(false);
        this.completed.emit();
      },
      error: () => {
        this.isSubmitting.set(false);
      }
    });
  }

  submitConversion(): void {
    const amount = this.convertAmount();
    const source = this.sourceCurrency();
    const target = this.targetCurrency();
    const rate = this.currentRate();

    if (!amount || amount <= 0 || source === target || !rate || this.amountExceedsError() || this.isSubmitting()) return;

    const sourceAvailable = this.activeSourceBucket()?.availableBalance ?? 0;
    const projectedSource = Math.max(0, sourceAvailable - amount);
    const targetAvailable = this.activeTargetBucket()?.availableBalance ?? 0;
    const estimatedReceived = this.estimatedTargetAmount();
    const projectedTarget = targetAvailable + estimatedReceived;

    const formattedSourceAmount = `${this.formatCurrencyPipe.transform(amount, source, 'decimal', 2)} ${source}`;
    const formattedReceived = `${this.formatCurrencyPipe.transform(estimatedReceived, target, 'decimal', 2)} ${target}`;
    const formattedRate = `1 ${source} = ${this.formatCurrencyPipe.transform(rate, target, 'decimal', 4)} ${target}`;
    const formattedProjectedSource = `${this.formatCurrencyPipe.transform(projectedSource, source, 'decimal', 2)} ${source}`;
    const formattedProjectedTarget = `${this.formatCurrencyPipe.transform(projectedTarget, target, 'decimal', 2)} ${target}`;

    const messageHtml = `
      <div class="dialog-receipt">
        <p class="dialog-receipt__intro">
          Confirm converting <strong>${formattedSourceAmount}</strong> into <strong class="is-success">${target}</strong>?
        </p>
        <div class="dialog-receipt__card">
          <div class="dialog-receipt__row">
            <span>Exchange Rate</span>
            <span class="dialog-receipt__value">${formattedRate}</span>
          </div>
          <div class="dialog-receipt__row">
            <span>Estimated Received</span>
            <span class="dialog-receipt__value dialog-receipt__value--success">+${formattedReceived}</span>
          </div>
          <div class="dialog-receipt__divider"></div>
          <div class="dialog-receipt__row">
            <span>New ${source} Available</span>
            <span class="dialog-receipt__value">${formattedProjectedSource}</span>
          </div>
          <div class="dialog-receipt__row dialog-receipt__row--total">
            <span>Est. New ${target} Available</span>
            <span class="dialog-receipt__value dialog-receipt__value--primary">${formattedProjectedTarget}</span>
          </div>
        </div>
        <span class="dialog-receipt__note">
          Final credited amount reflects the exact live rate and applicable FX conversion fee.
        </span>
      </div>
    `;

    this.dialogService.open({
      title: 'Confirm Currency Conversion',
      messageHtml,
      primaryLabel: 'Confirm Conversion',
      secondaryLabel: 'Cancel',
      primaryVariant: 'primary',
      isBlocking: true,
      onPrimary: () => this.executeConversion(amount, source, target)
    });
  }

  private executeConversion(amount: number, source: string, target: string): void {
    this.isSubmitting.set(true);
    this.walletService.convert({
      sourceCurrencyCode: source,
      targetCurrencyCode: target,
      amountToConvert: amount
    }).subscribe({
      next: () => {
        const formatted = this.formatCurrencyPipe.transform(amount, source, 'decimal', 2);
        this.toastService.success(`Converted ${formatted} ${source} to ${target}`);
        this.walletService.loadWallet();
        this.convertAmount.set(null);
        this.isSubmitting.set(false);
        this.completed.emit();
      },
      error: () => {
        this.isSubmitting.set(false);
      }
    });
  }
}