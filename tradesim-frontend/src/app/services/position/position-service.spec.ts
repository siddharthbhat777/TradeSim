import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PositionService } from './position-service';
import { PositionResponse } from '../../models/position';
import { environment } from '../../../environment/environment';

describe('PositionService', () => {
  let service: PositionService;
  let httpMock: HttpTestingController;

  const mockPositions: PositionResponse[] = [
    {
      stockId: 'stk-1',
      symbol: 'AAPL',
      quantity: 100,
      lockedQuantity: 20,
      averageBuyPrice: 150,
      realizedPnl: 0,
      unrealizedPnl: 500
    }
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        PositionService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });

    service = TestBed.inject(PositionService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should fetch positions from backend', () => {
    service.getPositions().subscribe(res => {
      expect(res).toEqual(mockPositions);
    });

    const req = httpMock.expectOne(`${environment.apiBaseURL}/positions`);
    expect(req.request.method).toBe('GET');
    req.flush(mockPositions);
  });

  it('should load positions into signal state', () => {
    service.loadPositions();

    const req = httpMock.expectOne(`${environment.apiBaseURL}/positions`);
    req.flush(mockPositions);

    expect(service.positions()).toEqual(mockPositions);
  });

  it('should reset positions to empty array on load error', () => {
    service.loadPositions();

    const req = httpMock.expectOne(`${environment.apiBaseURL}/positions`);
    req.flush('Error', { status: 500, statusText: 'Server Error' });

    expect(service.positions()).toEqual([]);
  });
});