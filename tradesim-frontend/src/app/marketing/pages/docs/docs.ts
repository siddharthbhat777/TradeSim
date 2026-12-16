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
import { DecimalPipe, isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Auth } from '../../components/auth/auth';
import { AuthService } from '../../../services/auth/auth-service';
import { AuthStatus } from '../../../constants/auth';
import { DialogService } from '../../../shared/components/dialog/dialog.service';

export interface DocNavItem {
  id: string;
  label: string;
}

export interface SimulatedBookLevel {
  id: string;
  price: number;
  qty: number;
  time: string;
  highlighted?: boolean;
}

export interface SimulatedFill {
  id: string;
  side: 'BUY' | 'SELL';
  price: number;
  qty: number;
  status: string;
}

export type RoleTab = 'TRADER' | 'REPRESENTATIVE' | 'ADMIN';
export type RegimeKey = 'NORMAL' | 'BULL_RUN' | 'FLASH_CRASH' | 'HIGH_VOLATILITY';

export interface RoleWorkflow {
  id: string;
  title: string;
  badge: string;
  summary: string;
  steps: string[];
}

export interface RegimeSpec {
  key: RegimeKey;
  label: string;
  tag: string;
  accent: 'primary' | 'success' | 'danger' | 'warning';
  description: string;
  retailBuySplit: string;
  trendCap: string;
  anchorTarget: string;
  spreadBoost: string;
  svgPath: string;
  areaPath: string;
}

const INITIAL_ASKS: SimulatedBookLevel[] = [
  { id: 'ask-3', price: 1452.5, qty: 200, time: '09:15:02' },
  { id: 'ask-2', price: 1451.0, qty: 120, time: '09:15:08' },
  { id: 'ask-1', price: 1450.0, qty: 80, time: '09:15:11' }
];

const INITIAL_BIDS: SimulatedBookLevel[] = [
  { id: 'bid-1', price: 1449.5, qty: 100, time: '09:15:04' },
  { id: 'bid-2', price: 1448.5, qty: 180, time: '09:15:09' },
  { id: 'bid-3', price: 1447.0, qty: 240, time: '09:15:12' }
];

@Component({
  selector: 'app-docs',
  imports: [DecimalPipe, RouterLink, Auth],
  templateUrl: './docs.html',
  styleUrl: './docs.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Docs implements OnInit, AfterViewInit {
  readonly authStatus = AuthStatus;

  private readonly authService = inject(AuthService);
  private readonly dialogService = inject(DialogService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  private readonly mobilePillBarRef = viewChild<ElementRef<HTMLDivElement>>('mobilePillBar');
  private readonly mobilePillButtons = viewChildren<ElementRef<HTMLButtonElement>>('mobilePillBtn');

  private isProgrammaticScroll = false;
  private programmaticScrollTimer?: ReturnType<typeof setTimeout>;
  private scrollRafId: number | null = null;

  readonly isLoggedIn = this.authService.isLoggedIn;
  readonly showAuth = computed(() => this.authService.showAuthDialog().show);

  readonly navItems: DocNavItem[] = [
    { id: 'quick-start', label: 'Quick Start' },
    { id: 'matching-engine', label: 'Matching Engine' },
    { id: 'wallet-risk', label: 'Wallet, FX & Risk' },
    { id: 'roles', label: 'Role Portals' },
    { id: 'simulation', label: 'Autonomous Bots' },
    { id: 'architecture', label: 'Architecture & UI' }
  ];

  readonly activeSection = signal<string>('quick-start');

  readonly asks = signal<SimulatedBookLevel[]>(INITIAL_ASKS.map(item => ({ ...item })));
  readonly bids = signal<SimulatedBookLevel[]>(INITIAL_BIDS.map(item => ({ ...item })));
  readonly lastExecutionPrice = signal<number>(1449.75);
  readonly fillLog = signal<SimulatedFill[]>([]);
  readonly orderCounter = signal<number>(1);

  readonly bestAsk = computed(() => {
    const levels = this.asks();
    return levels.length > 0 ? levels[levels.length - 1].price : null;
  });

  readonly bestBid = computed(() => {
    const levels = this.bids();
    return levels.length > 0 ? levels[0].price : null;
  });

  readonly spreadAmount = computed(() => {
    const ask = this.bestAsk();
    const bid = this.bestBid();
    if (ask === null || bid === null) return 0;
    return Math.max(0, Number((ask - bid).toFixed(2)));
  });

  readonly priceDropPercent = signal<number>(6);

  readonly riskSimulation = computed(() => {
    const drop = this.priceDropPercent();
    const initialPosition = 100000;
    const initialMargin = 20000;
    const marginLoan = 80000;
    const maintenanceFloor = 5000;

    const currentPositionValue = initialPosition * (1 - drop / 100);
    const unrealizedPnl = currentPositionValue - initialPosition;
    const equity = Math.max(0, currentPositionValue - marginLoan);
    const marginRatio = (equity / initialMargin) * 100;

    let status: 'SAFE' | 'WARNING' | 'LIQUIDATION' = 'SAFE';
    if (equity <= maintenanceFloor) {
      status = 'LIQUIDATION';
    } else if (equity <= maintenanceFloor * 1.6) {
      status = 'WARNING';
    }

    return {
      initialPosition,
      initialMargin,
      marginLoan,
      maintenanceFloor,
      currentPositionValue,
      unrealizedPnl,
      equity,
      marginRatio,
      status
    };
  });

  readonly activeRole = signal<RoleTab>('TRADER');
  readonly expandedWorkflowId = signal<string | null>('trader-orders');

  readonly roleWorkflows: Record<RoleTab, { title: string; subtitle: string; workflows: RoleWorkflow[] }> = {
    TRADER: {
      title: 'Retail Trader Workspace',
      subtitle: 'Multi-exchange trading, portfolio analytics, IPO subscriptions, and multi-currency funding.',
      workflows: [
        {
          id: 'trader-orders',
          title: 'Multi-Exchange Trading & Live Candlesticks',
          badge: 'Real-Time STOMP',
          summary: 'Browse NSE (INR) and NASDAQ (USD) exchanges with live market clocks, historical daily candles, and streaming intraday intervals.',
          steps: [
            'Select an exchange in Market Overview and filter stocks by sector, status, market cap tier, or currency-scoped price range.',
            'Inspect multi-timeframe candlesticks (1m, 5m, 15m, 1h, 1d) updated live via WebSocket ticks.',
            'Submit Market or Limit orders with DAY, IOC, or GTC time-in-force and review estimated margin + FX fees before execution.'
          ]
        },
        {
          id: 'trader-portfolio',
          title: 'Base Currency Portfolio Rollup & Margin Risk',
          badge: 'Live Valuation',
          summary: 'Hold international stocks while tracking total equity, asset allocation, and P&L unified in your base currency.',
          steps: [
            'Native stock prices convert automatically using hourly Frankfurter FX rates.',
            'Daily portfolio snapshots plot historical equity growth via the custom SVG area chart.',
            'Margin Health continuously tracks your margin loan, maintenance margin floor, and liquidation risk.'
          ]
        },
        {
          id: 'trader-ipo',
          title: 'IPO Center & Multi-Currency Wallet',
          badge: 'Double-Entry Ledger',
          summary: 'Subscribe to public offerings with locked holding mandates and convert balances across global currency buckets.',
          steps: [
            'Deposit simulated funds from your password-protected linked bank into your base currency bucket.',
            'Request Multi-Currency access from Admin to unlock live FX conversions between INR, USD, EUR, and other supported currencies.',
            'Apply to Ongoing IPOs; winning applicants receive shares upon allotment while non-allottees get instant automatic refunds.'
          ]
        }
      ]
    },
    REPRESENTATIVE: {
      title: 'Company Representative Portal',
      subtitle: 'Dual-mode access allowing corporate executives to manage listings, IPOs, cap tables, and team roles.',
      workflows: [
        {
          id: 'rep-listing',
          title: 'Hybrid Listing Architecture (IPO, Direct, or Dual-Track)',
          badge: 'Cap Table Engine',
          summary: 'Submit exchange listing drafts supporting pure IPOs, 100% direct listings, or hybrid splits combining insider allocations with public float.',
          steps: [
            'Managers or Primary Contacts draft symbol, target exchange, reference price, sector, price band, and total shares.',
            'Optionally allocate shares to active company representatives via the Cap Table while automatically reserving remaining float for IPO.',
            'Manager drafts enter Internal Review for Primary Contact approval before forwarding to the Exchange Admin.'
          ]
        },
        {
          id: 'rep-ipo',
          title: 'IPO Launch & Subscription Monitoring',
          badge: 'Primary Contact',
          summary: 'Configure public offerings for approved HALTED stocks and track live retail investor demand.',
          steps: [
            'Set issue price, lot size (shares per allottee), max allottees, and strict subscription open/close timestamps.',
            'Monitor incoming subscriber mandates and locked amounts in real time inside the Subscriptions tab.',
            'Re-draft rejected proposals cleanly with pre-filled parameters.'
          ]
        },
        {
          id: 'rep-team',
          title: 'Dual Workspace & Corporate Governance',
          badge: 'Treasury Trading',
          summary: 'Switch seamlessly between Corporate Mode and Trader Mode to release insider float onto the live order book.',
          steps: [
            'View authorized representatives, roles (PRIMARY_CONTACT vs. MANAGER), and transfer Primary Contact authority.',
            'After Direct Listing approval, credited insider shares appear directly in Trader Mode for staged limit selling.'
          ]
        }
      ]
    },
    ADMIN: {
      title: 'Exchange Admin Control Room',
      subtitle: 'Platform-wide governance over approvals, exchanges, indices, forex fees, users, and autonomous bot regimes.',
      workflows: [
        {
          id: 'admin-approvals',
          title: 'Approval Center & IPO Lottery Finalization',
          badge: '3-Queue Hub',
          summary: 'Review pending exchange listings, IPO offers, ready-for-allotment lotteries, and multi-currency wallet upgrades.',
          steps: [
            'Approve or reject listing applications with full Cap Table inspection and mandatory rejection reasoning.',
            'Approve IPO configurations to open retail subscription windows, then trigger Finalize & Allot after deadlines close.',
            'Finalization executes randomized allotment, debits winners, unlocks refunds for non-winners, and activates the stock for trading.'
          ]
        },
        {
          id: 'admin-market',
          title: 'Market Operations, Indices & Forex',
          badge: 'Global Controls',
          summary: 'Manage exchange lifecycles, halt or delist stocks, construct market-cap-weighted indices, and inspect FX rates.',
          steps: [
            'Create new exchanges with custom timezones, currencies, and local market open/close hours.',
            'Halt, activate, or delist individual stocks; delisting or halting automatically protects open orders.',
            'Build benchmark indices (e.g., NIFTY50, NDX100), add constituents, and initialize base market cap tracking.'
          ]
        },
        {
          id: 'admin-sim',
          title: 'Live Simulation Controls & Visibility Modes',
          badge: 'Real-Time Engine',
          summary: 'Control autonomous trading and corporate bots on the fly without restarting the backend.',
          steps: [
            'Toggle 24/7 Demo Mode (ignore real exchange market hours), tick speed (1s–60s), and volatility multiplier (0.1x–5.0x).',
            'Switch Market Regimes (Normal, Bull Run, Flash Crash, High Volatility) and trigger Corporate Bot cycles manually.',
            'Filter Admin directories between ALL, HUMANS_ONLY, and BOTS_ONLY using live visibility synchronization.'
          ]
        }
      ]
    }
  };

  readonly activeRegime = signal<RegimeKey>('NORMAL');

  readonly regimes: RegimeSpec[] = [
    {
      key: 'NORMAL',
      label: 'Normal Market',
      tag: 'Balanced',
      accent: 'primary',
      description: 'Symmetric 50/50 retail order flow anchored smoothly to each stock’s median historical valuation, producing organic two-way candles.',
      retailBuySplit: '50% Buy / 50% Sell',
      trendCap: '±12% Anchor Cap',
      anchorTarget: '0% Neutral Pull',
      spreadBoost: '1.0x Base Spread',
      svgPath: 'M 10 95 Q 55 82, 95 92 T 185 84 T 275 90 T 365 80 T 450 86',
      areaPath: 'M 10 95 Q 55 82, 95 92 T 185 84 T 275 90 T 365 80 T 450 86 L 450 140 L 10 140 Z'
    },
    {
      key: 'BULL_RUN',
      label: 'Bull Run',
      tag: 'Uptrend',
      accent: 'success',
      description: 'Retail demand shifts to 68% buys and Market Makers raise their target anchor by +18%, creating a sustained rally capped safely at +35%.',
      retailBuySplit: '68% Buy / 32% Sell',
      trendCap: '+35% Upper Cap',
      anchorTarget: '+18% Target Shift',
      spreadBoost: '1.1x Spread',
      svgPath: 'M 10 120 Q 65 112, 110 96 T 215 74 T 325 46 T 450 28',
      areaPath: 'M 10 120 Q 65 112, 110 96 T 215 74 T 325 46 T 450 28 L 450 140 L 10 140 Z'
    },
    {
      key: 'FLASH_CRASH',
      label: 'Flash Crash',
      tag: 'Sell-Off',
      accent: 'danger',
      description: 'Aggressive sell pressure widens Market Maker spreads by 1.8x and drives prices down toward -18% (capped at -35%) to stress-test margin liquidation.',
      retailBuySplit: '32% Buy / 68% Sell',
      trendCap: '-35% Lower Cap',
      anchorTarget: '-18% Target Shift',
      spreadBoost: '1.8x Wide Spread',
      svgPath: 'M 10 34 Q 70 40, 120 62 T 230 96 T 340 112 T 450 118',
      areaPath: 'M 10 34 Q 70 40, 120 62 T 230 96 T 340 112 T 450 118 L 450 140 L 10 140 Z'
    },
    {
      key: 'HIGH_VOLATILITY',
      label: 'High Volatility',
      tag: 'Choppy',
      accent: 'warning',
      description: 'Wide 1.6x spreads and amplified random momentum bursts create sharp intraday wicks in both directions while elastic mean reversion prevents drift.',
      retailBuySplit: '50% Buy / 50% Sell',
      trendCap: '±20% Swing Band',
      anchorTarget: '0% Elastic Pull',
      spreadBoost: '1.6x Wide Spread',
      svgPath: 'M 10 85 L 65 40 L 125 115 L 190 35 L 255 110 L 320 45 L 385 105 L 450 65',
      areaPath: 'M 10 85 L 65 40 L 125 115 L 190 35 L 255 110 L 320 45 L 385 105 L 450 65 L 450 140 L 10 140 Z'
    }
  ];

  readonly selectedRegimeSpec = computed(() =>
    this.regimes.find(r => r.key === this.activeRegime()) ?? this.regimes[0]
  );

  readonly botArchetypes = [
    {
      name: 'Market Maker',
      role: 'Two-Sided Liquidity',
      accent: 'primary',
      detail: 'Refreshes paired GTC bid/ask quotes around mid-price with dynamic volatility spreads, inventory balancing, and elastic pull back toward the stock’s fundamental anchor.'
    },
    {
      name: 'Trend Follower',
      role: 'Momentum Breakout',
      accent: 'success',
      detail: 'Compares 5-period vs. 20-period moving averages to place aggressive IOC limit orders, halting trend-chasing once price stretches beyond regime bounds.'
    },
    {
      name: 'Mean Reverter',
      role: 'Price Stabilizer',
      accent: 'warning',
      detail: 'Blends the 30-period rolling mean with each stock’s median historical close to buy sharp dips and sell overextended spikes.'
    },
    {
      name: 'Retail Noise',
      role: 'Organic Volume',
      accent: 'accent',
      detail: 'Injects natural order flow across market and IOC limit orders, scaling order size with the Admin Volatility Multiplier.'
    }
  ];

  readonly architectureCards = [
    {
      title: 'Spring Boot & Java 25',
      tag: 'Backend Core',
      detail: 'Modular domain services with transactional pessimistic row locking on wallet buckets, trading accounts, and positions.'
    },
    {
      title: 'In-Memory Lock Order Book',
      tag: 'Matching Engine',
      detail: 'Per-stock ReentrantLock priority queues guarantee strict Price-Time Priority execution with rollback-safe book recovery.'
    },
    {
      title: 'STOMP WebSockets',
      tag: 'Real-Time Stream',
      detail: 'Pushes live stock ticks, multi-interval candles, index recalculations, and role-scoped notifications directly to clients.'
    },
    {
      title: 'JWT + Cookie Rotation',
      tag: 'Security',
      detail: 'Short-lived access tokens paired with HTTP-only rotating refresh tokens, email OTP flows, and role-guarded endpoints.'
    },
    {
      title: 'Angular 21 Signals',
      tag: 'Frontend Engine',
      detail: 'OnPush standalone architecture with reactive Signals, URL-driven view persistence, and zero third-party UI libraries.'
    },
    {
      title: 'Hardened Non-Root Docker',
      tag: 'Production Ready',
      detail: 'Runs on BellSoft Hardened Liberica JRE 25 (non-root musl container) with PostgreSQL and automated CI verification.'
    }
  ];

  constructor() {
    effect(() => {
      const sectionId = this.activeSection();
      if (isPlatformBrowser(this.platformId)) {
        this.centerActiveMobilePill(sectionId);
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
        this.updateActiveSectionFromScroll();
      });
    };

    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    this.updateActiveSectionFromScroll();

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

  private updateActiveSectionFromScroll(): void {
    if (this.isProgrammaticScroll || typeof document === 'undefined') {
      return;
    }

    const docEl = document.documentElement;
    if (window.innerHeight + window.scrollY >= docEl.scrollHeight - 40) {
      const lastId = this.navItems[this.navItems.length - 1].id;
      if (this.activeSection() !== lastId) {
        this.activeSection.set(lastId);
      }
      return;
    }

    const triggerOffset = window.innerWidth < 1024 ? 164 : 128;
    let currentId = this.navItems[0].id;

    for (const item of this.navItems) {
      const el = document.getElementById(item.id);
      if (el && el.getBoundingClientRect().top <= triggerOffset) {
        currentId = item.id;
      }
    }

    if (this.activeSection() !== currentId) {
      this.activeSection.set(currentId);
    }
  }

  private centerActiveMobilePill(sectionId: string): void {
    const container = this.mobilePillBarRef()?.nativeElement;
    if (!container || container.scrollWidth <= container.clientWidth) {
      return;
    }

    const index = this.navItems.findIndex(item => item.id === sectionId);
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

  scrollToSection(id: string): void {
    this.activeSection.set(id);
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

  simulateMarketBuy(): void {
    const currentAsks = [...this.asks()];
    if (currentAsks.length === 0) {
      this.resetOrderBook();
      return;
    }

    let remaining = 150;
    const newFills: SimulatedFill[] = [];
    let lastPrice = this.lastExecutionPrice();
    let seq = this.orderCounter();

    for (let i = currentAsks.length - 1; i >= 0 && remaining > 0; i--) {
      const level = currentAsks[i];
      const filledQty = Math.min(remaining, level.qty);
      remaining -= filledQty;
      lastPrice = level.price;
      const leftover = level.qty - filledQty;

      newFills.push({
        id: `fill-${seq++}`,
        side: 'BUY',
        price: level.price,
        qty: filledQty,
        status: leftover === 0 ? 'FILLED' : 'PARTIAL'
      });

      if (leftover === 0) {
        currentAsks.splice(i, 1);
      } else {
        currentAsks[i] = { ...level, qty: leftover, highlighted: true };
      }
    }

    this.orderCounter.set(seq);
    this.asks.set(currentAsks);
    this.lastExecutionPrice.set(lastPrice);
    this.fillLog.update(existing => [...newFills.reverse(), ...existing].slice(0, 4));
  }

  simulateMarketSell(): void {
    const currentBids = [...this.bids()];
    if (currentBids.length === 0) {
      this.resetOrderBook();
      return;
    }

    let remaining = 120;
    const newFills: SimulatedFill[] = [];
    let lastPrice = this.lastExecutionPrice();
    let seq = this.orderCounter();

    for (let i = 0; i < currentBids.length && remaining > 0;) {
      const level = currentBids[i];
      const filledQty = Math.min(remaining, level.qty);
      remaining -= filledQty;
      lastPrice = level.price;
      const leftover = level.qty - filledQty;

      newFills.push({
        id: `fill-${seq++}`,
        side: 'SELL',
        price: level.price,
        qty: filledQty,
        status: leftover === 0 ? 'FILLED' : 'PARTIAL'
      });

      if (leftover === 0) {
        currentBids.splice(i, 1);
      } else {
        currentBids[i] = { ...level, qty: leftover, highlighted: true };
        i++;
      }
    }

    this.orderCounter.set(seq);
    this.bids.set(currentBids);
    this.lastExecutionPrice.set(lastPrice);
    this.fillLog.update(existing => [...newFills.reverse(), ...existing].slice(0, 4));
  }

  simulateRestingLimitBid(): void {
    const currentBid = this.bestBid() ?? 1449.5;
    const currentAsk = this.bestAsk() ?? 1451.0;
    const candidatePrice = Number(Math.min(currentAsk - 0.25, currentBid + 0.25).toFixed(2));
    const seq = this.orderCounter();

    const updatedBids = this.bids().map(b => ({ ...b, highlighted: false }));
    const existingIndex = updatedBids.findIndex(b => b.price === candidatePrice);

    if (existingIndex >= 0) {
      updatedBids[existingIndex] = {
        ...updatedBids[existingIndex],
        qty: updatedBids[existingIndex].qty + 60,
        highlighted: true
      };
    } else {
      updatedBids.push({
        id: `bid-sim-${seq}`,
        price: candidatePrice,
        qty: 60,
        time: 'LIVE',
        highlighted: true
      });
      updatedBids.sort((a, b) => b.price - a.price);
    }

    this.orderCounter.set(seq + 1);
    this.bids.set(updatedBids.slice(0, 4));
  }

  resetOrderBook(): void {
    this.asks.set(INITIAL_ASKS.map(item => ({ ...item })));
    this.bids.set(INITIAL_BIDS.map(item => ({ ...item })));
    this.lastExecutionPrice.set(1449.75);
    this.fillLog.set([]);
  }

  depthWidth(qty: number): number {
    return Math.min(100, Math.max(12, Math.round((qty / 260) * 100)));
  }

  onPriceDropInput(event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    if (!Number.isNaN(value)) {
      this.priceDropPercent.set(value);
    }
  }

  selectRole(role: RoleTab): void {
    this.activeRole.set(role);
    const firstWorkflow = this.roleWorkflows[role].workflows[0];
    this.expandedWorkflowId.set(firstWorkflow ? firstWorkflow.id : null);
  }

  toggleWorkflow(id: string): void {
    this.expandedWorkflowId.update(current => (current === id ? null : id));
  }

  selectRegime(key: RegimeKey): void {
    this.activeRegime.set(key);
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
}