import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Summary } from './summary/summary';
import { HistoryChart } from './history-chart/history-chart';
import { Allocation } from './allocation/allocation';
import { HoldingsTable } from './holdings-table/holdings-table';
import { PortfolioService } from '../../../services/portfolio/portfolio-service';
import { RiskService } from '../../../services/risk/risk-service';
import { TradingAccountService } from '../../../services/trading-account/trading-account-service';
import { NotificationService } from '../../../services/notification/notification-service';
import { AreaChartData } from '../../../shared/components/charts/area-chart/area-chart';
import { PieChartData } from '../../../shared/components/charts/pie-chart-container/pie-chart/pie-chart';
import { RiskResponse } from '../../../models/risk';

const CHART_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)'
];

@Component({
  selector: 'app-portfolio',
  imports: [Summary, HistoryChart, Allocation, HoldingsTable],
  templateUrl: './portfolio.html',
  styleUrl: './portfolio.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Portfolio implements OnInit {
  private readonly portfolioService = inject(PortfolioService);
  private readonly riskService = inject(RiskService);
  private readonly tradingAccountService = inject(TradingAccountService);
  private readonly notificationService = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly portfolio = this.portfolioService.portfolio;
  readonly historyData = signal<AreaChartData[]>([]);
  readonly riskData = signal<RiskResponse | null>(null);

  readonly baseCurrency = computed(() => this.tradingAccountService.tradingAccount()?.baseCurrency || 'INR');

  readonly exposureData = computed<PieChartData[]>(() => {
    const currentPortfolio = this.portfolio();
    if (!currentPortfolio) return [];

    const data: PieChartData[] = [];

    if (currentPortfolio.totalCashValue > 0) {
      data.push({
        id: 'cash',
        label: 'Cash Balance',
        value: currentPortfolio.totalCashValue,
        color: 'var(--success)'
      });
    }

    currentPortfolio.holdings.forEach((holding, index) => {
      data.push({
        id: holding.stockId,
        label: holding.symbol,
        value: holding.currentValue,
        color: CHART_COLORS[(index + 1) % CHART_COLORS.length]
      });
    });

    return data;
  });

  ngOnInit(): void {
    if (!this.tradingAccountService.tradingAccount()) {
      this.tradingAccountService.loadTradingAccount();
    }

    this.loadData();

    this.notificationService.notificationEvents$.pipe(
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(event => {
      if (['ORDER_FILLED', 'MARGIN_LIQUIDATION', 'CAP_TABLE_ALLOCATION', 'IPO_ALLOTMENT'].includes(event.type)) {
        this.loadData();
      }
    });
  }

  private loadData(): void {
    this.portfolioService.loadPortfolio();

    this.portfolioService.getPortfolioHistory().subscribe({
      next: (history) => {
        this.historyData.set(history.map(item => ({
          time: item.snapshotDate,
          value: item.equity
        })));
      }
    });

    this.riskService.getMyRisk().subscribe({
      next: (risk) => {
        this.riskData.set(risk);
      }
    });
  }
}