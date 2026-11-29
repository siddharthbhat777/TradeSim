import { booleanAttribute, ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, signal, viewChild, viewChildren } from '@angular/core';
import { ControlValueAccessor, NgControl, FormsModule } from '@angular/forms';
import { generateUniqueId } from '../../utils/id-generator';
import { Dropdown } from '../dropdown/dropdown';

export interface SegmentOption<T = unknown> {
  label: string;
  value: T;
  disabled?: boolean;
  badgeCount?: number;
}

@Component({
  selector: 'app-segmented-control',
  imports: [Dropdown, FormsModule],
  templateUrl: './segmented-control.html',
  styleUrl: './segmented-control.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-size]': 'size()',
    '[class.full-width]': 'fullWidth()',
    '[class.morph-to-dropdown]': 'enableDropdownOnMobile()'
  }
})
export class SegmentedControl<T = unknown> implements ControlValueAccessor {
  private readonly ngControl = inject(NgControl, { optional: true, self: true });
  private readonly uid = generateUniqueId('seg');

  readonly options = input.required<SegmentOption<T>[]>();
  readonly label = input<string>('');
  readonly size = input<'small' | 'medium' | 'large'>('medium');
  readonly fullWidth = input(false, { transform: booleanAttribute });
  readonly required = input(false, { transform: booleanAttribute });
  readonly ariaLabel = input<string>('Segmented Control');
  readonly errorMessage = input<string>('Please select an option.');
  readonly enableDropdownOnMobile = input(true, { transform: booleanAttribute });

  readonly labelId = `seg-label-${this.uid}`;
  readonly errorId = `seg-error-${this.uid}`;

  protected readonly selectedIndex = signal<number>(-1);
  protected readonly focusIndex = signal<number>(0);
  protected readonly cvaDisabled = signal(false);
  protected readonly touched = signal(false);
  protected readonly justSelected = signal(false);

  private pendingValue: T | null = null;
  private onChange: (value: T | null) => void = () => { };
  private onTouched: () => void = () => { };

  readonly segmentButtons = viewChildren<ElementRef<HTMLButtonElement>>('segmentButton');
  private readonly mobileDropdown = viewChild<Dropdown<T>>(Dropdown);

  protected readonly disabledState = computed(() => this.cvaDisabled());

  protected readonly dropdownOptions = computed(() => {
    return this.options().map(opt => ({
      ...opt,
      originalLabel: opt.label,
      label: (opt.badgeCount && opt.badgeCount > 0) ? `${opt.label} (${opt.badgeCount})` : opt.label
    }));
  });

  protected readonly currentValue = computed(() => {
    const index = this.selectedIndex();
    return index >= 0 && index < this.options().length ? this.options()[index].value : null;
  });

  protected readonly showError = computed(() => {
    if (!this.required()) return false;
    const control = this.ngControl?.control;
    if (control) {
      return control.invalid && (control.touched || control.dirty);
    }
    return this.touched() && this.selectedIndex() === -1;
  });

  protected readonly shouldReserveMessageSpace = computed(() => {
    const control = this.ngControl?.control;
    return this.required() || (control?.validator || control?.asyncValidator);
  });

  constructor() {
    if (this.ngControl) {
      this.ngControl.valueAccessor = this;
    }

    effect(() => {
      const opts = this.options();
      if (this.pendingValue !== null && opts.length > 0) {
        const index = opts.findIndex(opt => opt.value === this.pendingValue);
        if (index !== -1) {
          this.selectedIndex.set(index);
          this.focusIndex.set(index);
          this.pendingValue = null;
        }
      }
    });
  }

  writeValue(value: T | null | undefined): void {
    if (value === null || value === undefined) {
      this.pendingValue = null;
      this.selectedIndex.set(-1);
      return;
    }
    const index = this.options().findIndex(opt => opt.value === value);
    this.selectedIndex.set(index);
    if (index !== -1) {
      this.focusIndex.set(index);
      this.pendingValue = null;
    } else {
      this.pendingValue = value;
    }
  }

  registerOnChange(fn: (value: T | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.cvaDisabled.set(isDisabled);
  }

  selectIndex(index: number) {
    if (this.disabledState() || this.options()[index].disabled) return;

    if (this.selectedIndex() === index) {
      if (this.required()) return;
      this.pendingValue = null;
      this.selectedIndex.set(-1);
      this.onChange(null);
    } else {
      this.pendingValue = null;
      this.selectedIndex.set(index);
      this.onChange(this.options()[index].value);
    }
    this.markTouched();
    this.focusIndex.set(index);

    this.justSelected.set(true);
    setTimeout(() => this.justSelected.set(false), 300);
  }

  protected onDropdownChange(value: T | null): void {
    const index = this.options().findIndex(opt => opt.value === value);
    if (index !== -1) {
      this.selectIndex(index);
    } else if (value === null) {
      if (this.required()) {
        const current = this.currentValue();
        if (current !== null) {
          this.mobileDropdown()?.writeValue(current);
        }
        return;
      }
      this.pendingValue = null;
      this.selectedIndex.set(-1);
      this.onChange(null);
      this.markTouched();
    }
  }

  markTouched() {
    if (!this.touched()) {
      this.touched.set(true);
      this.onTouched();
    }
  }

  onKeydown(event: KeyboardEvent) {
    if (this.disabledState()) return;

    const options = this.options();
    let newIndex = this.focusIndex();

    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        event.preventDefault();
        do {
          newIndex = (newIndex + 1) % options.length;
        } while (options[newIndex].disabled);
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        event.preventDefault();
        do {
          newIndex = (newIndex - 1 + options.length) % options.length;
        } while (options[newIndex].disabled);
        break;
      case 'Home':
        event.preventDefault();
        newIndex = options.findIndex(o => !o.disabled);
        break;
      case 'End':
        event.preventDefault();
        for (let i = options.length - 1; i >= 0; i--) {
          if (!options[i].disabled) {
            newIndex = i;
            break;
          }
        }
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        this.selectIndex(newIndex);
        return;
      default:
        return;
    }

    this.focusIndex.set(newIndex);
    this.focusButton(newIndex);
  }

  private focusButton(index: number) {
    const buttons = this.segmentButtons();
    if (buttons && buttons[index]) {
      buttons[index].nativeElement.focus();
    }
  }
}