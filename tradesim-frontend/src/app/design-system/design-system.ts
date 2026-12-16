import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  OnInit,
  PLATFORM_ID,
  signal,
  viewChild,
  viewChildren
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Auth } from '../marketing/components/auth/auth';
import { AuthService } from '../services/auth/auth-service';
import { AuthStatus } from '../constants/auth';
import { Logo } from '../shared/components/logo/logo';
import { ToastService } from '../shared/components/toast/toast.service';
import { Button } from '../shared/components/button/button';
import { Badge } from '../shared/components/badge/badge';
import { Card } from '../shared/components/card/card';
import { Alert } from '../shared/components/alert/alert';
import { Tooltip } from '../shared/components/tooltip/tooltip';
import { CustomInput } from '../shared/components/input/input';
import { InputDirective } from '../shared/directives/input';
import { Checkbox } from '../shared/components/checkbox/checkbox';
import { CheckboxGroup } from '../shared/components/checkbox/checkbox-group/checkbox-group';
import { Toggle } from '../shared/components/toggle/toggle';
import { Dropdown, DropdownOption } from '../shared/components/dropdown/dropdown';
import { SegmentedControl, SegmentOption } from '../shared/components/segmented-control/segmented-control';
import { NumberStepper } from '../shared/components/number-stepper/number-stepper';
import { EmptyState } from '../shared/components/empty-state/empty-state';
import { InlineLoader } from '../shared/components/loaders/inline-loader/inline-loader';
import { Skeleton } from '../shared/components/loaders/skeleton/skeleton';
import { DialogService } from '../shared/components/dialog/dialog.service';
import { Pagination } from '../shared/components/pagination/pagination';
import { Table, TableCellDirective, TableColumn } from '../shared/components/table/table';
import { PriceIndicator } from '../shared/components/price-indicator/price-indicator';
import { PieChart } from '../shared/components/charts/pie-chart-container/pie-chart/pie-chart';
import { Legend } from '../shared/components/charts/legend/legend';
import { PieChartContainer } from '../shared/components/charts/pie-chart-container/pie-chart-container';
import { TimeAgoPipe } from '../shared/pipes/time-ago-pipe';
import { CandlestickChart, CandlestickData } from '../shared/components/charts/candlestick-chart/candlestick-chart';
import { AreaChart, AreaChartData } from '../shared/components/charts/area-chart/area-chart';
import { Slider } from '../shared/components/slider/slider';
import { Drawer, DrawerPosition } from '../shared/components/drawer/drawer';
import { FormatCurrencyPipe } from '../shared/pipes/format-currency-pipe';
import { CountryNamePipe } from '../shared/pipes/country-name-pipe';

interface DocSection {
  title: string;
  items: { id: string; name: string }[];
}

@Component({
  selector: 'app-design-system',
  imports: [
    FormsModule,
    RouterLink,
    Auth,
    Logo,
    Button,
    Badge,
    Card,
    Alert,
    Tooltip,
    CustomInput,
    InputDirective,
    Checkbox,
    CheckboxGroup,
    Toggle,
    Dropdown,
    SegmentedControl,
    NumberStepper,
    EmptyState,
    InlineLoader,
    Skeleton,
    Pagination,
    Table,
    TableCellDirective,
    PriceIndicator,
    PieChart,
    Legend,
    PieChartContainer,
    TimeAgoPipe,
    CandlestickChart,
    AreaChart,
    Slider,
    Drawer,
    FormatCurrencyPipe,
    CountryNamePipe
  ],
  templateUrl: './design-system.html',
  styleUrl: './design-system.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DesignSystem implements OnInit, AfterViewInit {
  readonly authStatus = AuthStatus;

  private readonly authService = inject(AuthService);
  private readonly toastService = inject(ToastService);
  protected readonly dialogService = inject(DialogService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  private readonly mobilePillBarRef = viewChild<ElementRef<HTMLDivElement>>('mobilePillBar');
  private readonly mobilePillButtons = viewChildren<ElementRef<HTMLButtonElement>>('mobilePillBtn');

  private isProgrammaticScroll = false;
  private programmaticScrollTimer?: ReturnType<typeof setTimeout>;
  private scrollRafId: number | null = null;

  readonly isLoggedIn = this.authService.isLoggedIn;
  readonly showAuth = computed(() => this.authService.showAuthDialog().show);

  readonly previewTheme = signal<'dark' | 'light'>('dark');
  readonly activeItemId = signal<string>('logo');

  readonly navigation: DocSection[] = [
    {
      title: 'Foundations & Branding',
      items: [
        { id: 'logo', name: 'Logo' },
        { id: 'colors', name: 'Color Palette' },
        { id: 'typography', name: 'Typography' }
      ]
    },
    {
      title: 'Core Components',
      items: [
        { id: 'button', name: 'Button' },
        { id: 'badge', name: 'Badge' },
        { id: 'card', name: 'Card' }
      ]
    },
    {
      title: 'Forms & Controls',
      items: [
        { id: 'input', name: 'Input' },
        { id: 'checkbox', name: 'Checkbox' },
        { id: 'toggle', name: 'Toggle' },
        { id: 'dropdown', name: 'Dropdown' },
        { id: 'segmented-control', name: 'Segmented Control' },
        { id: 'number-stepper', name: 'Number Stepper' },
        { id: 'slider', name: 'Slider' }
      ]
    },
    {
      title: 'Feedback & States',
      items: [
        { id: 'alert', name: 'Alert' },
        { id: 'toast', name: 'Toast' },
        { id: 'empty-state', name: 'Empty State' },
        { id: 'loaders', name: 'Loaders' }
      ]
    },
    {
      title: 'Overlays & Popups',
      items: [
        { id: 'dialog', name: 'Dialog' },
        { id: 'tooltip', name: 'Tooltip' },
        { id: 'drawer', name: 'Drawer' }
      ]
    },
    {
      title: 'Data Display',
      items: [
        { id: 'table', name: 'Table' },
        { id: 'pagination', name: 'Pagination' },
        { id: 'price-indicator', name: 'Price Indicator' }
      ]
    },
    {
      title: 'Charts & Visualizations',
      items: [
        { id: 'pie-chart', name: 'Pie Chart' },
        { id: 'legend', name: 'Legend' },
        { id: 'pie-chart-container', name: 'Pie Chart Container' },
        { id: 'candlestick-chart', name: 'Candlestick Chart' },
        { id: 'area-chart', name: 'Area Chart' }
      ]
    },
    {
      title: 'Utilities & Pipes',
      items: [
        { id: 'time-ago', name: 'Time Ago Pipe' },
        { id: 'format-currency', name: 'Format Currency Pipe' },
        { id: 'country-name', name: 'Country Name Pipe' }
      ]
    }
  ];

  readonly flatNavItems = this.navigation.flatMap(section => section.items);

  readonly colorGroups = [
    {
      group: 'Background & Surface',
      tokens: [
        { name: 'Background', variable: '--background' },
        { name: 'Surface', variable: '--surface' },
        { name: 'Surface Sec', variable: '--surface-secondary' }
      ]
    },
    {
      group: 'Borders & Outlines',
      tokens: [
        { name: 'Border', variable: '--border' },
        { name: 'Outline BG', variable: '--outline-bg' },
        { name: 'Outline Border', variable: '--outline-border' }
      ]
    },
    {
      group: 'Brand Actions',
      tokens: [
        { name: 'Primary', variable: '--primary' },
        { name: 'Secondary', variable: '--secondary' },
        { name: 'Accent', variable: '--accent' }
      ]
    },
    {
      group: 'Semantic / Feedback',
      tokens: [
        { name: 'Success', variable: '--success' },
        { name: 'Danger', variable: '--danger' },
        { name: 'Warning', variable: '--warning' }
      ]
    },
    {
      group: 'Charts',
      tokens: [
        { name: 'Chart 1', variable: '--chart-1' },
        { name: 'Chart 2', variable: '--chart-2' },
        { name: 'Chart 3', variable: '--chart-3' },
        { name: 'Chart 4', variable: '--chart-4' },
        { name: 'Chart 5', variable: '--chart-5' }
      ]
    }
  ];

  logoCodeSnippet = `<app-logo size="large" [showText]="true"></app-logo>`;

  dummyEmail = '';
  dummyNotes = '';

  singleCheckbox = false;
  checkboxIndeterminate = true;

  permissions = [
    { id: 'create', name: 'Create Documents' },
    { id: 'read', name: 'Read Documents' },
    { id: 'update', name: 'Update Documents' },
    { id: 'delete', name: 'Delete Documents' }
  ];

  selectedPermissions = ['read'];

  toggleBasic = false;
  toggleSmall = false;
  toggleLarge = true;
  toggleSuccess = true;
  toggleDelete = true;
  toggleCustom = false;

  frameworkOptions: DropdownOption[] = [
    { label: 'Angular', value: 'angular' },
    { label: 'React', value: 'react' },
    { label: 'Vue', value: 'vue' },
    { label: 'Svelte', value: 'svelte' },
    { label: 'Solid', value: 'solid', disabled: true }
  ];
  selectedFramework = null;

  countryOptions: DropdownOption[] = [
    { label: 'United States', value: 'us', icon: '' },
    { label: 'United Kingdom', value: 'uk', icon: '' },
    { label: 'Canada', value: 'ca', icon: '' },
    { label: 'Australia', value: 'au', icon: '' },
    { label: 'Germany', value: 'de', icon: '' },
    { label: 'Japan', value: 'jp', icon: '' },
    { label: 'India', value: 'in', icon: '' }
  ];
  selectedCountry = null;

  viewOptions: SegmentOption[] = [
    { label: 'Map', value: 'map' },
    { label: 'Transit', value: 'transit' },
    { label: 'Satellite', value: 'satellite' }
  ];
  selectedView = 'map';

  sizeOptions: SegmentOption[] = [
    { label: 'Daily', value: 'daily' },
    { label: 'Weekly', value: 'weekly' },
    { label: 'Monthly', value: 'monthly' },
    { label: 'Yearly', value: 'yearly' }
  ];
  selectedFrequency = 'weekly';

  planOptions: SegmentOption[] = [
    { label: 'Free', value: 'free' },
    { label: 'Pro (Locked)', value: 'pro', disabled: true },
    { label: 'Enterprise', value: 'ent' }
  ];
  selectedPlan = 'free';

  notificationOptions: SegmentOption[] = [
    { label: 'All', value: 'all', badgeCount: 12 },
    { label: 'Mentions', value: 'mentions', badgeCount: 3 },
    { label: 'Archived', value: 'archived' }
  ];
  selectedNotifications = 'all';

  stepperBasic = 0;
  stepperLimited = 5;
  stepperLarge = 10;
  stepperMixed = 0;

  singleSliderValue = 50;
  rangeSliderValue: [number, number] = [20, 80];

  drawerOpen = signal(false);
  drawerPosition = signal<DrawerPosition>('right');

  protected pagTotalItems = signal(87);
  protected pagCurrentPage = signal(1);
  protected pagPageSize = signal(10);

  protected tableIsLoading = signal(false);
  protected tableCurrentPage = signal(1);
  protected tablePageSize = signal(10);

  protected tableColumns = signal<TableColumn<any>[]>([
    { key: 'id', header: 'ID', width: '80px' },
    { key: 'name', header: 'User Name' },
    { key: 'status', header: 'Status', align: 'center' },
    { key: 'actions', header: 'Actions', align: 'right' }
  ]);

  protected tableData = signal([
    { id: '101', name: 'Siddharth Bhat', status: 'Active' },
    { id: '102', name: 'John Doe', status: 'Inactive' },
    { id: '103', name: 'Jane Smith', status: 'Active' },
    { id: '104', name: 'Alice Johnson', status: 'Pending' }
  ]);

  protected chartDemoData = signal([
    { id: 'tech', label: 'Technology', value: 45000, color: '#3b82f6' },
    { id: 'health', label: 'Healthcare', value: 25000, color: '#10b981' },
    { id: 'finance', label: 'Financials', value: 20000, color: '#f59e0b' },
    { id: 'energy', label: 'Energy', value: 10000, color: '#ef4444' }
  ]);

  protected candlestickDemoData = signal<CandlestickData[]>(
    Array.from({ length: 100 }).map((_, i) => {
      const date = new Date('2026-01-01T09:15:00');
      date.setDate(date.getDate() + i);
      const base = 150 + Math.sin(i * 0.1) * 20 + i * 0.5;
      return {
        time: date,
        open: base,
        high: base + Math.random() * 5 + 2,
        low: base - Math.random() * 5 - 2,
        close: base + (Math.random() * 6 - 3)
      };
    })
  );

  protected areaDemoData = signal<AreaChartData[]>(
    Array.from({ length: 100 }).map((_, i) => {
      const date = new Date('2026-01-01T09:15:00');
      date.setDate(date.getDate() + i);
      const base = 50000 + Math.sin(i * 0.1) * 5000 + i * 200;
      return {
        time: date,
        value: base + (Math.random() * 1000 - 500)
      };
    })
  );

  protected activePieSlice = signal<string | null>(null);
  protected activeLegendId = signal<string | null>(null);

  protected containerIsLoading = signal(false);

  protected readonly rightNow = new Date();
  protected readonly fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
  protected readonly twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
  protected readonly threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
  protected readonly oneYearAgo = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);

  constructor() {
    effect(() => {
      const itemId = this.activeItemId();
      if (isPlatformBrowser(this.platformId)) {
        this.centerActiveMobilePill(itemId);
      }
    });
  }

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId) && !window.location.hash) {
      window.scrollTo(0, 0);
    }
  }

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const onScrollOrResize = () => {
      if (this.scrollRafId !== null) {
        return;
      }
      this.scrollRafId = window.requestAnimationFrame(() => {
        this.scrollRafId = null;
        this.updateActiveItemFromScroll();
      });
    };

    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    this.updateActiveItemFromScroll();

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
      if (this.scrollRafId !== null) {
        window.cancelAnimationFrame(this.scrollRafId);
      }
      if (this.programmaticScrollTimer) {
        clearTimeout(this.programmaticScrollTimer);
      }
    });
  }

  private updateActiveItemFromScroll(): void {
    if (this.isProgrammaticScroll || typeof document === 'undefined') {
      return;
    }

    const docEl = document.documentElement;
    if (window.innerHeight + window.scrollY >= docEl.scrollHeight - 40) {
      const lastId = this.flatNavItems[this.flatNavItems.length - 1].id;
      if (this.activeItemId() !== lastId) {
        this.activeItemId.set(lastId);
      }
      return;
    }

    const triggerOffset = window.innerWidth < 1024 ? 164 : 128;
    let currentId = this.flatNavItems[0].id;

    for (const item of this.flatNavItems) {
      const el = document.getElementById(item.id);
      if (el && el.getBoundingClientRect().top <= triggerOffset) {
        currentId = item.id;
      }
    }

    if (this.activeItemId() !== currentId) {
      this.activeItemId.set(currentId);
    }
  }

  private centerActiveMobilePill(itemId: string): void {
    const container = this.mobilePillBarRef()?.nativeElement;
    if (!container || container.scrollWidth <= container.clientWidth) {
      return;
    }

    const index = this.flatNavItems.findIndex(item => item.id === itemId);
    if (index < 0) {
      return;
    }

    const pillEl = this.mobilePillButtons()[index]?.nativeElement;
    if (!pillEl) {
      return;
    }

    const maxScrollLeft = container.scrollWidth - container.clientWidth;
    const desiredLeft = pillEl.offsetLeft - container.clientWidth / 2 + pillEl.offsetWidth / 2;
    const clampedLeft = Math.max(0, Math.min(desiredLeft, maxScrollLeft));

    if (typeof container.scrollTo === 'function') {
      container.scrollTo({ left: clampedLeft, behavior: 'smooth' });
    } else {
      container.scrollLeft = clampedLeft;
    }
  }

  setPreviewTheme(theme: 'dark' | 'light'): void {
    this.previewTheme.set(theme);
  }

  scrollTo(id: string): void {
    this.activeItemId.set(id);
    if (!isPlatformBrowser(this.platformId)) return;

    const element = document.getElementById(id);
    if (element) {
      this.isProgrammaticScroll = true;
      if (this.programmaticScrollTimer) {
        clearTimeout(this.programmaticScrollTimer);
      }
      this.programmaticScrollTimer = setTimeout(() => {
        this.isProgrammaticScroll = false;
      }, 650);

      const headerOffset = window.innerWidth < 1024 ? 142 : 96;
      const y = element.getBoundingClientRect().top + window.scrollY - headerOffset;
      window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
    }
  }

  showAuthDialog(status: AuthStatus): void {
    this.authService.showAuthDialog.set({
      show: true,
      status
    });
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
    this.authService.showAuthDialog.update(state => ({
      ...state,
      show: false
    }));
  }

  protected toggleContainerLoading(): void {
    this.containerIsLoading.update(v => !v);
  }

  protected onPieHover(id: string | null): void {
    this.activePieSlice.set(id);
  }

  protected onLegendHover(id: string | null): void {
    this.activeLegendId.set(id);
  }

  protected toggleTableLoading(): void {
    this.tableIsLoading.update(v => !v);
  }

  async copyCode(code: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(code);
      this.toastService.success('Copied to clipboard!', { position: 'bottom-right' });
    } catch {
      this.toastService.danger('Failed to copy code to clipboard', { position: 'bottom-right' });
    }
  }

  showSuccessToast(): void {
    this.toastService.success('Your settings have been saved successfully.');
  }

  showErrorToast(): void {
    this.toastService.danger('Connection lost. Please check your network.');
  }

  showWarningToast(): void {
    this.toastService.warning('Your session will expire in 2 minutes.');
  }

  showInfoToast(): void {
    this.toastService.info('A new software update is available.');
  }

  showActionToast(): void {
    this.toastService.info('Please review the updated privacy policy.', {
      duration: 10000,
      action: {
        label: 'Review',
        onClick: () => this.toastService.success('Policy review opened.')
      }
    });
  }

  showPositionToast(): void {
    this.toastService.success('This toast appears at the top center.', {
      position: 'top-center'
    });
  }

  handleEmptyStateAction(): void {
    this.toastService.success('Action triggered from empty state.');
  }

  triggerStandardDialog(): void {
    this.dialogService.open({
      title: 'Action Completed',
      message: 'Your settings have been saved successfully. You can now continue using the application.',
      primaryLabel: 'Got it'
    });
  }

  triggerConfirmDialog(): void {
    this.dialogService.open({
      title: 'Rich Text Dialog',
      messageHtml: 'A total of <strong>30,000.00 INR</strong> will be locked securely.',
      primaryLabel: 'Confirm',
      secondaryLabel: 'Cancel',
      primaryVariant: 'primary'
    });
  }

  triggerBlockingDialog(): void {
    this.dialogService.open({
      title: 'Session Expired',
      message: 'Your authentication session has expired due to inactivity. Please log in again to continue.',
      primaryLabel: 'Log In',
      primaryVariant: 'danger',
      isBlocking: true
    });
  }

  openDrawer(pos: DrawerPosition): void {
    this.drawerPosition.set(pos);
    this.drawerOpen.set(true);
  }
}