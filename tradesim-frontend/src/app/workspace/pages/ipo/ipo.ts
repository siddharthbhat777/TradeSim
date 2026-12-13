import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SegmentedControl } from '../../../shared/components/segmented-control/segmented-control';
import { OngoingIpos } from './ongoing-ipos/ongoing-ipos';
import { AppliedIpos } from './applied-ipos/applied-ipos';
import { UpcomingIpos } from './upcoming-ipos/upcoming-ipos';

export type IpoTab = 'ONGOING' | 'APPLIED' | 'UPCOMING';

@Component({
  selector: 'app-ipo',
  imports: [
    FormsModule,
    SegmentedControl,
    OngoingIpos,
    AppliedIpos,
    UpcomingIpos
  ],
  templateUrl: './ipo.html',
  styleUrl: './ipo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Ipo implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router, { optional: true });
  private readonly destroyRef = inject(DestroyRef);

  readonly activeTab = signal<IpoTab>('ONGOING');
  readonly isMobile = signal<boolean>(false);

  readonly tabOptions = computed(() => {
    const mobile = this.isMobile();
    return [
      { label: mobile ? 'Ongoing' : 'Ongoing IPOs', value: 'ONGOING' },
      { label: mobile ? 'Applied' : 'My Applications', value: 'APPLIED' },
      { label: mobile ? 'Upcoming' : 'Upcoming IPOs', value: 'UPCOMING' }
    ];
  });

  constructor() {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mediaQueryList = window.matchMedia('(max-width: 768px)');
      this.isMobile.set(mediaQueryList.matches);
      const listener = (event: MediaQueryListEvent) => this.isMobile.set(event.matches);
      mediaQueryList.addEventListener('change', listener);
      this.destroyRef.onDestroy(() => mediaQueryList.removeEventListener('change', listener));
    }
  }

  ngOnInit(): void {
    this.route.queryParams.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const tab = params['tab'] as IpoTab;
      if (tab && ['ONGOING', 'APPLIED', 'UPCOMING'].includes(tab)) {
        this.activeTab.set(tab);
      }
    });
  }

  onTabChange(tab: IpoTab): void {
    if (!tab) return;
    this.activeTab.set(tab);
    this.router?.navigate([], {
      relativeTo: this.route,
      queryParams: { tab },
      queryParamsHandling: 'merge',
      replaceUrl: true
    });
  }
}