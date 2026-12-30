import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Auth } from '../../components/auth/auth';
import { AuthService } from '../../../services/auth/auth-service';
import { AuthStatus } from '../../../constants/auth';
import { DialogService } from '../../../shared/components/dialog/dialog.service';
import { Hero } from './hero/hero';
import { Mechanics } from './mechanics/mechanics';
import { Infrastructure } from './infrastructure/infrastructure';
import { Cta } from './cta/cta';

@Component({
  selector: 'app-landing-page',
  imports: [RouterLink, Auth, Hero, Mechanics, Infrastructure, Cta],
  templateUrl: './landing-page.html',
  styleUrl: './landing-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LandingPage implements OnInit {
  readonly authStatus = AuthStatus;

  private readonly authService = inject(AuthService);
  private readonly dialogService = inject(DialogService);

  readonly isLoggedIn = this.authService.isLoggedIn;
  readonly isDemoModeEnabled = this.authService.isDemoModeEnabled;
  readonly showAuth = computed(() => this.authService.showAuthDialog().show);

  ngOnInit(): void {
    if (!this.isLoggedIn()) {
      this.authService.getDemoAccounts?.().subscribe({
        error: () => {
        }
      });
    }
  }

  showAuthDialog(status: AuthStatus): void {
    this.authService.showAuthDialog.set({
      show: true,
      status
    });
  }

  openDemoPicker(): void {
    this.authService.openDemoPicker();
  }

  logoutUser(): void {
    this.dialogService.open({
      title: 'Log Out',
      message: 'Are you sure you want to log out of your session?',
      primaryLabel: 'Log Out',
      secondaryLabel: 'Cancel',
      onPrimary: () => {
        this.authService.logout().subscribe();
      }
    });
  }

  closeAuth(): void {
    this.authService.showAuthDialog.update(authStatus => ({
      ...authStatus,
      show: false
    }));
  }
}