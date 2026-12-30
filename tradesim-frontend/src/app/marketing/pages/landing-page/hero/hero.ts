import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-hero',
  imports: [RouterLink],
  templateUrl: './hero.html',
  styleUrl: './hero.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Hero {
  readonly isLoggedIn = input.required<boolean>();
  readonly demoEnabled = input<boolean>(false);
  readonly openAuth = output<void>();
  readonly openDemo = output<void>();
}