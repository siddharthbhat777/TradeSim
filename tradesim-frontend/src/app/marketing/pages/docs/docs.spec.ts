import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Docs } from './docs';

describe('Docs', () => {
  let component: Docs;
  let fixture: ComponentFixture<Docs>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Docs],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(Docs);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should sweep ask liquidity on simulated market buy and reset cleanly', () => {
    component.simulateMarketBuy();

    expect(component.fillLog().length).toBe(2);
    expect(component.lastExecutionPrice()).toBe(1451);
    expect(component.asks().length).toBe(2);

    component.resetOrderBook();
    expect(component.asks().length).toBe(3);
    expect(component.fillLog().length).toBe(0);
  });

  it('should transition margin health states as simulated drawdown increases', () => {
    component.priceDropPercent.set(5);
    expect(component.riskSimulation().status).toBe('SAFE');

    component.priceDropPercent.set(13);
    expect(component.riskSimulation().status).toBe('WARNING');

    component.priceDropPercent.set(16);
    expect(component.riskSimulation().status).toBe('LIQUIDATION');
  });

  it('should switch role tabs and update active regime', () => {
    component.selectRole('ADMIN');
    expect(component.activeRole()).toBe('ADMIN');
    expect(component.expandedWorkflowId()).toBe('admin-approvals');

    component.selectRegime('FLASH_CRASH');
    expect(component.selectedRegimeSpec().key).toBe('FLASH_CRASH');
  });
});