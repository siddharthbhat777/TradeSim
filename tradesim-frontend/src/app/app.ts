import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import {
  NavigationCancel,
  NavigationCancellationCode,
  NavigationEnd,
  NavigationError,
  Router,
  RouterOutlet
} from '@angular/router';
import { filter, take } from 'rxjs/operators';
import { Dialog } from './shared/components/dialog/dialog';
import { Toast } from './shared/components/toast/toast';
import { Loader } from './shared/components/loaders/loader/loader';
import { LoaderService } from './shared/components/loaders/loader/loader.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Dialog, Toast, Loader],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class App {
  private readonly router = inject(Router);
  private readonly loaderService = inject(LoaderService);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    if (!this.router.navigated) {
      let released = false;
      const releaseLoader = () => {
        if (!released) {
          released = true;
          this.loaderService.hide();
        }
      };

      this.loaderService.show();

      const sub = this.router.events.pipe(
        filter(
          event =>
            event instanceof NavigationEnd ||
            event instanceof NavigationError ||
            (event instanceof NavigationCancel && event.code !== NavigationCancellationCode.Redirect)
        ),
        take(1)
      ).subscribe(() => releaseLoader());

      this.destroyRef.onDestroy(() => {
        sub.unsubscribe();
        releaseLoader();
      });
    }
  }
}