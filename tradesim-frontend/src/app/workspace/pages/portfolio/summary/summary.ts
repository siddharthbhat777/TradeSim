import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LowerCasePipe } from '@angular/common';
import { Card } from '../../../../shared/components/card/card';
import { PriceIndicator } from '../../../../shared/components/price-indicator/price-indicator';
import { Skeleton } from '../../../../shared/components/loaders/skeleton/skeleton';
import { PortfolioResponse } from '../../../../models/portfolio';
import { RiskResponse } from '../../../../models/risk';
import { FormatCurrencyPipe } from '../../../../shared/pipes/format-currency-pipe';

@Component({
  selector: 'app-summary',
  imports: [LowerCasePipe, Card, PriceIndicator, Skeleton, FormatCurrencyPipe],
  templateUrl: './summary.html',
  styleUrl: './summary.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Summary {
  readonly portfolio = input.required<PortfolioResponse | null>();
  readonly risk = input.required<RiskResponse | null>();
  readonly baseCurrency = input.required<string>();
  readonly isLoading = input<boolean>(false);
  readonly isRiskLoading = input<boolean>(false);

  readonly marginUsedPercent = computed(() => {
    const currentRisk = this.risk();
    if (!currentRisk || currentRisk.equity === 0) return 0;
    const percentage = (currentRisk.marginUsed / currentRisk.equity) * 100;
    return Math.min(100, percentage);
  });
}