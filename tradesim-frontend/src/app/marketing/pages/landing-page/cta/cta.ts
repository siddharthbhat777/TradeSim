import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-cta',
  imports: [RouterLink],
  templateUrl: './cta.html',
  styleUrl: './cta.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Cta {
  readonly isLoggedIn = input.required<boolean>();
  readonly demoEnabled = input<boolean>(false);
  readonly openAuth = output<void>();
  readonly openDemo = output<void>();
}