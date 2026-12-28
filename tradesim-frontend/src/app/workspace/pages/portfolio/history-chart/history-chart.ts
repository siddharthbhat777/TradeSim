import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Card } from '../../../../shared/components/card/card';
import { AreaChart, AreaChartData } from '../../../../shared/components/charts/area-chart/area-chart';
import { Skeleton } from '../../../../shared/components/loaders/skeleton/skeleton';

@Component({
  selector: 'app-history-chart',
  imports: [Card, AreaChart, Skeleton],
  templateUrl: './history-chart.html',
  styleUrl: './history-chart.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HistoryChart {
  readonly data = input.required<AreaChartData[]>();
  readonly baseCurrency = input.required<string>();
  readonly isLoading = input<boolean>(false);
}