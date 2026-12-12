import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SimulationService } from './simulation-service';
import { environment } from '../../../environment/environment';
import { SimulationStatusResponse } from '../../models/simulation';

describe('SimulationService', () => {
  let service: SimulationService;
  let httpMock: HttpTestingController;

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
    activeBotOrders: 14
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        SimulationService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });
    service = TestBed.inject(SimulationService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should fetch simulation status', () => {
    service.getStatus().subscribe(res => {
      expect(res).toEqual(mockStatus);
    });

    const req = httpMock.expectOne(`${environment.apiBaseURL}/admin/simulation/status`);
    expect(req.request.method).toBe('GET');
    req.flush(mockStatus);
  });

  it('should update simulation config', () => {
    const payload = { visibilityMode: 'HUMANS_ONLY' as const, tickIntervalSeconds: 1 };

    service.updateConfig(payload).subscribe(res => {
      expect(res.visibilityMode).toBe('HUMANS_ONLY');
    });

    const req = httpMock.expectOne(`${environment.apiBaseURL}/admin/simulation/config`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(payload);
    req.flush({ ...mockStatus, ...payload });
  });

  it('should trigger corporate cycle', () => {
    service.triggerCorporateCycle().subscribe(res => {
      expect(res).toEqual(mockStatus);
    });

    const req = httpMock.expectOne(`${environment.apiBaseURL}/admin/simulation/corporate-cycle/trigger`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({});
    req.flush(mockStatus);
  });
});