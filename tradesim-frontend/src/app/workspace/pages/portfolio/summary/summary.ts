import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LowerCasePipe } from '@angular/common';
import { Card } from '../../../../shared/components/card/card';
import { PriceIndicator } from '../../../../shared/components/price-indicator/price-indicator';
import { Skeleton } from '../../../../shared/components/loaders/skeleton/skeleton';
import { PortfolioResponse } from '../../../../models/portfolio';
import { RiskResponse } from '../../../../models/risk';
import { FormatCurrencyPipe } from '../../../../shared/pipes/format-currency-pipe';

const COMPACT_THRESHOLD = 100_000;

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

  readonly hasEquityData = computed(() => {
    const p = this.portfolio();
    if (!p) return false;
    return (p.equity ?? 0) !== 0
      || (p.totalCashValue ?? 0) > 0
      || (p.totalValue ?? 0) > 0
      || (p.holdings?.length ?? 0) > 0
      || (p.marginLoan ?? 0) > 0;
  });

  readonly hasRealizedPnlData = computed(() => {
    const p = this.portfolio();
    if (!p) return false;
    return (p.totalRealizedPnl ?? 0) !== 0
      || (p.holdings?.length ?? 0) > 0
      || (p.totalInvested ?? 0) > 0;
  });

  readonly hasUnrealizedPnlData = computed(() => {
    const p = this.portfolio();
    if (!p) return false;
    return (p.totalUnrealizedPnl ?? 0) !== 0
      || (p.holdings?.length ?? 0) > 0;
  });

  readonly hasMarginData = computed(() => {
    const r = this.risk();
    if (!r) return false;
    return (r.equity ?? 0) > 0
      || (r.marginUsed ?? 0) > 0
      || (r.maintenanceMargin ?? 0) > 0;
  });

  readonly useCompactEquity = computed(() => Math.abs(this.portfolio()?.equity ?? 0) >= COMPACT_THRESHOLD);
  readonly useCompactRealizedPnl = computed(() => Math.abs(this.portfolio()?.totalRealizedPnl ?? 0) >= COMPACT_THRESHOLD);
  readonly useCompactUnrealizedPnl = computed(() => Math.abs(this.portfolio()?.totalUnrealizedPnl ?? 0) >= COMPACT_THRESHOLD);
  readonly useCompactMarginUsed = computed(() => Math.abs(this.risk()?.marginUsed ?? 0) >= COMPACT_THRESHOLD);
  readonly useCompactMaintMargin = computed(() => Math.abs(this.risk()?.maintenanceMargin ?? 0) >= COMPACT_THRESHOLD);

  readonly marginUsedPercent = computed(() => {
    const currentRisk = this.risk();
    if (!currentRisk || currentRisk.equity === 0) return 0;
    const percentage = (currentRisk.marginUsed / currentRisk.equity) * 100;
    return Math.min(100, percentage);
  });
}