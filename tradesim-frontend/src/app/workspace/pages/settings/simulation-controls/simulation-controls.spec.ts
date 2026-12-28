import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { SimulationControls } from './simulation-controls';
import { SimulationService } from '../../../../services/simulation/simulation-service';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { SimulationStatusResponse } from '../../../../models/simulation';

describe('SimulationControls', () => {
  let component: SimulationControls;
  let fixture: ComponentFixture<SimulationControls>;
  let simulationServiceMock: any;
  let toastServiceMock: any;

  const mockStatus: SimulationStatusResponse = {
    visibilityMode: 'ALL',
    tradingBotsEnabled: true,
    corporateBotsEnabled: true,
    ignoreMarketHours: true,
    tickIntervalSeconds: 3,
    volatilityMultiplier: 1,
    marketRegime: 'NORMAL',
    totalBots: 24,
    marketMakerCount: 3,
    trendFollowerCount: 3,
    meanReverterCount: 3,
    retailNoiseCount: 3,
    corporateBotCount: 12,
    activeBotOrders: 16
  };

  beforeAll(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation(query => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  beforeEach(async () => {
    simulationServiceMock = {
      getStatus: vi.fn().mockReturnValue(of(mockStatus)),
      updateConfig: vi.fn().mockImplementation((req: any) => of({ ...mockStatus, ...req })),
      triggerCorporateCycle: vi.fn().mockReturnValue(of(mockStatus))
    };

    toastServiceMock = {
      success: vi.fn(),
      danger: vi.fn()
    };

    await TestBed.configureTestingModule({
      imports: [SimulationControls],
      providers: [
        { provide: SimulationService, useValue: simulationServiceMock },
        { provide: ToastService, useValue: toastServiceMock }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SimulationControls);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create and load simulation status', () => {
    expect(component).toBeTruthy();
    expect(simulationServiceMock.getStatus).toHaveBeenCalledTimes(1);
    expect(component.status()?.totalBots).toBe(24);
  });

  it('should update global visibility mode', () => {
    component.updateVisibilityMode('HUMANS_ONLY');

    expect(simulationServiceMock.updateConfig).toHaveBeenCalledWith({ visibilityMode: 'HUMANS_ONLY' });
    expect(component.selectedVisibilityMode()).toBe('HUMANS_ONLY');
    expect(toastServiceMock.success).toHaveBeenCalled();
  });

  it('should toggle demo mode and emit demoModeChanged', () => {
    const emitted: boolean[] = [];
    component.demoModeChanged.subscribe((val) => emitted.push(val));

    component.toggleIgnoreMarketHours(false);

    expect(simulationServiceMock.updateConfig).toHaveBeenCalledWith({ ignoreMarketHours: false });
    expect(emitted).toEqual([false]);
    expect(toastServiceMock.success).toHaveBeenCalledWith(
      'Demo Mode disabled (standard market hours and unlocked settings restored).'
    );
  });

  it('should update market regime when selecting a new scenario', () => {
    component.selectRegime('BULL_RUN');

    expect(simulationServiceMock.updateConfig).toHaveBeenCalledWith({ marketRegime: 'BULL_RUN' });
    expect(component.currentRegime()).toBe('BULL_RUN');
    expect(toastServiceMock.success).toHaveBeenCalled();
  });

  it('should update tick speed and volatility', () => {
    component.updateTickInterval(1);
    expect(simulationServiceMock.updateConfig).toHaveBeenCalledWith({ tickIntervalSeconds: 1 });

    component.updateVolatility(2);
    expect(simulationServiceMock.updateConfig).toHaveBeenCalledWith({ volatilityMultiplier: 2 });
  });

  it('should trigger corporate cycle on demand', () => {
    component.triggerCorporateCycle();

    expect(simulationServiceMock.triggerCorporateCycle).toHaveBeenCalledTimes(1);
    expect(toastServiceMock.success).toHaveBeenCalledWith('Corporate bot cycle executed.');
  });
});