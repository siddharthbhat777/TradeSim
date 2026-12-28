import { ChangeDetectionStrategy, Component, computed, inject, OnInit, output, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Card } from '../../../../shared/components/card/card';
import { Toggle } from '../../../../shared/components/toggle/toggle';
import { SegmentedControl, SegmentOption } from '../../../../shared/components/segmented-control/segmented-control';
import { Button } from '../../../../shared/components/button/button';
import { Badge } from '../../../../shared/components/badge/badge';
import { InlineLoader } from '../../../../shared/components/loaders/inline-loader/inline-loader';
import { Skeleton } from '../../../../shared/components/loaders/skeleton/skeleton';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { SimulationService } from '../../../../services/simulation/simulation-service';
import {
  MarketRegime,
  SimulationStatusResponse,
  UpdateSimulationConfigRequest,
  VisibilityMode
} from '../../../../models/simulation';

interface RegimeCardOption {
  value: MarketRegime;
  title: string;
  subtitle: string;
  badgeColor: 'primary' | 'success' | 'danger' | 'warning';
  tag: string;
}

@Component({
  selector: 'app-simulation-controls',
  imports: [
    DecimalPipe,
    FormsModule,
    Card,
    Toggle,
    SegmentedControl,
    Button,
    Badge,
    InlineLoader,
    Skeleton
  ],
  templateUrl: './simulation-controls.html',
  styleUrl: './simulation-controls.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SimulationControls implements OnInit {
  private readonly simulationService = inject(SimulationService);
  private readonly toast = inject(ToastService);

  readonly demoModeChanged = output<boolean>();

  readonly toggleSkeletons = [0, 1, 2];
  readonly status = signal<SimulationStatusResponse | null>(null);
  readonly isLoading = signal(true);
  readonly isUpdating = signal(false);
  readonly isTriggeringCycle = signal(false);

  readonly visibilityOptions: SegmentOption<VisibilityMode>[] = [
    { label: 'All Entities', value: 'ALL' },
    { label: 'Humans Only', value: 'HUMANS_ONLY' },
    { label: 'Bots Only', value: 'BOTS_ONLY' }
  ];

  readonly tickSpeedOptions: SegmentOption<number>[] = [
    { label: 'Slow (8s)', value: 8 },
    { label: 'Normal (3s)', value: 3 },
    { label: 'Fast (1s)', value: 1 }
  ];

  readonly volatilityOptions: SegmentOption<number>[] = [
    { label: 'Calm (0.5x)', value: 0.5 },
    { label: 'Normal (1.0x)', value: 1 },
    { label: 'High (2.0x)', value: 2 },
    { label: 'Extreme (3.0x)', value: 3 }
  ];

  readonly regimeCards: RegimeCardOption[] = [
    {
      value: 'NORMAL',
      title: 'Normal Market',
      subtitle: 'Balanced two-way liquidity with organic order-book drift and mean reversion.',
      badgeColor: 'primary',
      tag: 'Balanced'
    },
    {
      value: 'BULL_RUN',
      title: 'Bull Run',
      subtitle: 'Upward momentum bias with elevated retail buying and aggressive trend bids.',
      badgeColor: 'success',
      tag: 'Risk-On'
    },
    {
      value: 'FLASH_CRASH',
      title: 'Flash Crash',
      subtitle: 'Heavy sell pressure, widened maker spreads, and rapid downward price discovery.',
      badgeColor: 'danger',
      tag: 'Stress'
    },
    {
      value: 'HIGH_VOLATILITY',
      title: 'High Volatility',
      subtitle: 'Wide two-sided swings and expanded spreads simulating earnings or macro shocks.',
      badgeColor: 'warning',
      tag: 'Choppy'
    }
  ];

  readonly selectedVisibilityMode = computed(() => this.status()?.visibilityMode ?? 'ALL');
  readonly selectedTickInterval = computed(() => this.status()?.tickIntervalSeconds ?? 3);
  readonly selectedVolatility = computed(() => Number(this.status()?.volatilityMultiplier ?? 1));
  readonly currentRegime = computed(() => this.status()?.marketRegime ?? 'NORMAL');

  ngOnInit(): void {
    this.loadStatus();
  }

  loadStatus(): void {
    this.isLoading.set(true);
    this.simulationService.getStatus().subscribe({
      next: (res) => {
        this.status.set(res);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.toast.danger(this.extractError(err));
      }
    });
  }

  refreshTelemetry(): void {
    this.isUpdating.set(true);
    this.simulationService.getStatus().subscribe({
      next: (res) => {
        this.status.set(res);
        this.isUpdating.set(false);
      },
      error: (err) => {
        this.isUpdating.set(false);
        this.toast.danger(this.extractError(err));
      }
    });
  }

  updateVisibilityMode(mode: VisibilityMode): void {
    if (!mode || mode === this.status()?.visibilityMode) return;
    const label = this.visibilityOptions.find(o => o.value === mode)?.label ?? mode;
    this.patchConfig({ visibilityMode: mode }, `Global platform visibility switched to ${label}.`);
  }

  toggleTradingBots(enabled: boolean): void {
    if (this.status()?.tradingBotsEnabled === enabled) return;
    this.patchConfig({ tradingBotsEnabled: enabled }, `Trading bots ${enabled ? 'enabled' : 'paused'}.`);
  }

  toggleCorporateBots(enabled: boolean): void {
    if (this.status()?.corporateBotsEnabled === enabled) return;
    this.patchConfig({ corporateBotsEnabled: enabled }, `Corporate bots ${enabled ? 'enabled' : 'paused'}.`);
  }

  toggleIgnoreMarketHours(enabled: boolean): void {
    if (this.status()?.ignoreMarketHours === enabled) return;
    this.patchConfig(
      { ignoreMarketHours: enabled },
      enabled
        ? 'Demo Mode enabled (24/7 continuous trading and settings protection active).'
        : 'Demo Mode disabled (standard market hours and unlocked settings restored).'
    );
  }

  updateTickInterval(seconds: number): void {
    if (!seconds || seconds === this.status()?.tickIntervalSeconds) return;
    this.patchConfig({ tickIntervalSeconds: seconds }, `Simulation tick speed set to every ${seconds}s.`);
  }

  updateVolatility(multiplier: number): void {
    const current = Number(this.status()?.volatilityMultiplier ?? 1);
    if (!multiplier || Math.abs(multiplier - current) < 0.001) return;
    this.patchConfig({ volatilityMultiplier: multiplier }, `Volatility multiplier set to ${multiplier}x.`);
  }

  selectRegime(regime: MarketRegime): void {
    if (this.isUpdating() || regime === this.status()?.marketRegime) return;
    const label = this.regimeCards.find(c => c.value === regime)?.title ?? regime;
    this.patchConfig({ marketRegime: regime }, `Market regime switched to ${label}.`);
  }

  triggerCorporateCycle(): void {
    this.isTriggeringCycle.set(true);
    this.simulationService.triggerCorporateCycle().subscribe({
      next: (res) => {
        this.status.set(res);
        this.isTriggeringCycle.set(false);
        this.toast.success('Corporate bot cycle executed.');
      },
      error: (err) => {
        this.isTriggeringCycle.set(false);
        this.toast.danger(this.extractError(err));
      }
    });
  }

  private patchConfig(request: UpdateSimulationConfigRequest, successMessage: string): void {
    this.isUpdating.set(true);
    this.simulationService.updateConfig(request).subscribe({
      next: (res) => {
        this.status.set(res);
        this.isUpdating.set(false);
        this.toast.success(successMessage);
        if (request.ignoreMarketHours !== undefined) {
          this.demoModeChanged.emit(res.ignoreMarketHours);
        }
      },
      error: (err) => {
        this.isUpdating.set(false);
        this.toast.danger(this.extractError(err));
      }
    });
  }

  private extractError(error: unknown): string {
    const httpError = error as HttpErrorResponse;
    return httpError.error?.message ?? 'Failed to update simulation controls.';
  }
}