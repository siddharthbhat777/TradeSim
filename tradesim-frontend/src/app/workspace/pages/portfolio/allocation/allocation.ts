import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Card } from '../../../../shared/components/card/card';
import { PieChartContainer } from '../../../../shared/components/charts/pie-chart-container/pie-chart-container';
import { PieChartData } from '../../../../shared/components/charts/pie-chart-container/pie-chart/pie-chart';
import { Skeleton } from '../../../../shared/components/loaders/skeleton/skeleton';

@Component({
  selector: 'app-allocation',
  imports: [Card, PieChartContainer, Skeleton],
  templateUrl: './allocation.html',
  styleUrl: './allocation.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Allocation {
  readonly data = input.required<PieChartData[]>();
  readonly baseCurrency = input.required<string>();
  readonly isLoading = input<boolean>(false);
}