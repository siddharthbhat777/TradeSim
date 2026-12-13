import { ChangeDetectionStrategy, Component, effect, ElementRef, signal, viewChild } from '@angular/core';

@Component({
  selector: 'app-infrastructure',
  templateUrl: './infrastructure.html',
  styleUrl: './infrastructure.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Infrastructure {
  private readonly gridElement = viewChild<ElementRef<HTMLElement>>('infrastructureGrid');
  readonly isVisible = signal<boolean>(false);

  constructor() {
    effect((onCleanup) => {
      const el = this.gridElement()?.nativeElement;
      if (!el) return;

      if (typeof window === 'undefined' || !('IntersectionObserver' in window)) {
        this.isVisible.set(true);
        return;
      }

      const observer = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting) {
          this.isVisible.set(true);
          observer.disconnect();
        }
      }, { threshold: 0.15 });

      observer.observe(el);
      onCleanup(() => observer.disconnect());
    });
  }
}