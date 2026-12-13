import { ChangeDetectionStrategy, Component, computed, effect, input, linkedSignal, output, signal, untracked } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Stock } from '../../../../../models/stock';
import { Wallet } from '../../../../../models/wallet';
import { Button } from '../../../../../shared/components/button/button';
import { Card } from '../../../../../shared/components/card/card';
import { SegmentedControl, SegmentOption } from '../../../../../shared/components/segmented-control/segmented-control';
import { NumberStepper } from '../../../../../shared/components/number-stepper/number-stepper';
import { CustomInput } from '../../../../../shared/components/input/input';
import { InputDirective } from '../../../../../shared/directives/input';
import { Dropdown, DropdownOption } from '../../../../../shared/components/dropdown/dropdown';

export interface OrderTicketPayload {
  orderSide: 'BUY' | 'SELL';
  orderType: 'MARKET' | 'LIMIT';
  timeInForce: 'DAY' | 'IOC' | 'GTC';
  orderQuantity: number;
  limitPrice: number | null;
  fundingCurrency: string;
}

@Component({
  selector: 'app-order-ticket',
  imports: [DecimalPipe, FormsModule, Button, Card, SegmentedControl, NumberStepper, CustomInput, InputDirective, Dropdown],
  templateUrl: './order-ticket.html',
  styleUrl: './order-ticket.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class OrderTicket {
  readonly stock = input.required<Stock>();
  readonly wallet = input.required<Wallet | null>();
  readonly baseCurrency = input.required<string>();
  readonly supportedCurrencies = input.required<string[]>();
  readonly availableShares = input<number>(0);

  readonly reviewOrder = output<OrderTicketPayload>();
  readonly openDeposit = output<string>();

  private readonly stockId = computed(() => this.stock().id);

  readonly orderSide = signal<'BUY' | 'SELL'>('BUY');
  readonly orderType = signal<'MARKET' | 'LIMIT'>('MARKET');
  readonly timeInForce = signal<'DAY' | 'IOC' | 'GTC'>('DAY');
  readonly orderQuantity = signal<number>(1);
  readonly limitPrice = linkedSignal<string, number | null>({
    source: this.stockId,
    computation: (id, previous) =>
      previous && previous.source === id
        ? previous.value
        : untracked(() => this.stock().currentPrice)
  });

  readonly fundingMethod = signal<'BASE' | 'CUSTOM'>('BASE');
  readonly customCurrency = signal<string | null>(null);

  readonly sideOptions: SegmentOption<'BUY' | 'SELL'>[] = [
    { label: 'Buy', value: 'BUY' },
    { label: 'Sell', value: 'SELL' }
  ];

  readonly typeOptions: SegmentOption<'MARKET' | 'LIMIT'>[] = [
    { label: 'Market', value: 'MARKET' },
    { label: 'Limit', value: 'LIMIT' }
  ];

  readonly tifOptions: SegmentOption<'DAY' | 'IOC' | 'GTC'>[] = [
    { label: 'Day', value: 'DAY' },
    { label: 'IOC', value: 'IOC' },
    { label: 'GTC', value: 'GTC' }
  ];

  readonly fundingMethodOptions = computed<SegmentOption<'BASE' | 'CUSTOM'>[]>(() => {
    const base = this.baseCurrency();
    const isApproved = this.wallet()?.multiCurrencyStatus === 'APPROVED';
    return [
      { label: `Base (${base})`, value: 'BASE' },
      { label: 'Other Wallet', value: 'CUSTOM', disabled: !isApproved }
    ];
  });

  readonly walletBucketOptions = computed<DropdownOption<string>[]>(() => {
    const currentWallet = this.wallet();
    return this.supportedCurrencies().map(currency => {
      const bucket = currentWallet?.buckets.find(item => item.currency === currency);
      const balance = bucket ? bucket.availableBalance : 0;
      return {
        label: `${currency} (Available: ${balance.toFixed(2)})`,
        value: currency
      };
    });
  });

  readonly resolvedFundingCurrency = computed(() => {
    if (this.fundingMethod() === 'BASE') return this.baseCurrency();
    return this.customCurrency() || this.baseCurrency();
  });

  readonly financials = computed(() => {
    const qty = this.orderQuantity();
    const type = this.orderType();
    const side = this.orderSide();
    const price = type === 'LIMIT' ? (this.limitPrice() ?? 0) : this.stock().currentPrice;

    const subtotalInStockCurrency = qty * price;
    const fundingCurrency = this.resolvedFundingCurrency();
    const currentWallet = this.wallet();

    let available = 0;
    if (currentWallet) {
      const bucket = currentWallet.buckets.find(item => item.currency === fundingCurrency);
      if (bucket) available = bucket.availableBalance;
    }

    const hasFunds = side === 'SELL' || available > 0;
    const hasShares = side === 'BUY' || (this.availableShares() > 0 && qty <= this.availableShares());
    const canReview = side === 'BUY' ? hasFunds : hasShares;

    return {
      subtotalInStockCurrency,
      hasFunds,
      hasShares,
      canReview
    };
  });

  constructor() {
    effect(() => {
      if (this.fundingMethod() === 'CUSTOM' && !this.customCurrency()) {
        const firstOther = this.supportedCurrencies().find(code => code !== this.baseCurrency());
        if (firstOther) this.customCurrency.set(firstOther);
      }
    });
  }

  setMaxQuantity(): void {
    const max = this.availableShares();
    if (max > 0) {
      this.orderQuantity.set(max);
    }
  }

  onReviewClick(): void {
    this.reviewOrder.emit({
      orderSide: this.orderSide(),
      orderType: this.orderType(),
      timeInForce: this.timeInForce(),
      orderQuantity: this.orderQuantity(),
      limitPrice: this.limitPrice(),
      fundingCurrency: this.resolvedFundingCurrency()
    });
  }

  onDepositClick(): void {
    this.openDeposit.emit(this.resolvedFundingCurrency());
  }
}