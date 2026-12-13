import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ExchangeService } from '../../../../services/exchange/exchange-service';
import { Badge } from '../../../../shared/components/badge/badge';

@Component({
  selector: 'app-clock',
  imports: [DatePipe, Badge],
  templateUrl: './clock.html',
  styleUrl: './clock.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Clock {
  readonly exchangeId = input<string | null>(null);

  private readonly exchangeService = inject(ExchangeService);

  readonly currentTime = signal<Date | null>(null);
  readonly timezone = signal<string>('');
  readonly isOpen = signal<boolean>(false);
  readonly isLoaded = signal<boolean>(false);

  constructor() {
    effect((onCleanup) => {
      const id = this.exchangeId();
      this.isLoaded.set(false);

      if (!id) {
        return;
      }

      let intervalId: ReturnType<typeof setInterval> | null = null;

      const subscription = this.exchangeService.getMarketClock(id).subscribe({
        next: (clock) => {
          this.currentTime.set(new Date(clock.currentInstant));
          this.timezone.set(clock.timezone);
          this.isOpen.set(clock.marketOpenNow);
          this.isLoaded.set(true);

          intervalId = setInterval(() => {
            this.currentTime.update(date => (date ? new Date(date.getTime() + 1000) : null));
          }, 1000);
        },
        error: () => {
          this.isLoaded.set(false);
        }
      });

      onCleanup(() => {
        subscription.unsubscribe();
        if (intervalId) {
          clearInterval(intervalId);
        }
      });
    });
  }
}