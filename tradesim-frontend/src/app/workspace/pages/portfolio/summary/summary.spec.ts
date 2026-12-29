import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Summary } from './summary';

describe('Summary', () => {
  let component: Summary;
  let fixture: ComponentFixture<Summary>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Summary],
    }).compileComponents();

    fixture = TestBed.createComponent(Summary);
    component = fixture.componentInstance;

    fixture.componentRef.setInput('portfolio', {
      totalCashValue: 5000,
      totalValue: 10000,
      equity: 15000,
      totalInvested: 9500,
      totalRealizedPnl: 0,
      totalUnrealizedPnl: 500,
      totalPnl: 500,
      marginLoan: 0,
      baseCurrency: 'USD',
      holdings: []
    });

    fixture.componentRef.setInput('risk', {
      equity: 15000,
      marginUsed: 2000,
      maintenanceMargin: 1000,
      unrealizedPnl: 500,
      marginRatio: 0.13,
      riskLevel: 'SAFE',
      isUnderLiquidation: false
    });

    fixture.componentRef.setInput('baseCurrency', 'USD');

    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should calculate marginUsedPercent correctly', () => {
    expect(component.marginUsedPercent()).toBeCloseTo((2000 / 15000) * 100, 2);
  });

  it('should enable compact formatting for large values to prevent card overflow', () => {
    fixture.componentRef.setInput('baseCurrency', 'INR');
    fixture.componentRef.setInput('portfolio', {
      holdings: [],
      totalCashValue: 0,
      marginLoan: 0,
      totalValue: 7200000,
      totalInvested: 0,
      totalUnrealizedPnl: 7200000,
      totalRealizedPnl: 0,
      totalPnl: 7200000,
      equity: 7200000,
      baseCurrency: 'INR'
    });
    fixture.detectChanges();

    expect(component.useCompactEquity()).toBe(true);
    expect(component.useCompactUnrealizedPnl()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('72 L');
  });

  it('should render dashes when portfolio and risk have no activity yet', () => {
    fixture.componentRef.setInput('portfolio', {
      holdings: [],
      totalCashValue: 0,
      marginLoan: 0,
      totalValue: 0,
      totalInvested: 0,
      totalUnrealizedPnl: 0,
      totalRealizedPnl: 0,
      totalPnl: 0,
      equity: 0,
      baseCurrency: 'INR'
    });
    fixture.componentRef.setInput('risk', {
      equity: 0,
      marginUsed: 0,
      maintenanceMargin: 0,
      unrealizedPnl: 0,
      marginRatio: 0,
      riskLevel: 'SAFE',
      isUnderLiquidation: false
    });
    fixture.detectChanges();

    expect(component.hasEquityData()).toBe(false);
    expect(component.hasRealizedPnlData()).toBe(false);
    expect(component.hasUnrealizedPnlData()).toBe(false);
    expect(component.hasMarginData()).toBe(false);

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Used: --');
    expect(text).toContain('Maint: --');
  });
});