import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { OrderService } from './order-service';
import { environment } from '../../../environment/environment';
import { OrderHistoryResponse } from '../../models/order';

describe('OrderService', () => {
  let service: OrderService;
  let httpMock: HttpTestingController;

  const mockOrder: OrderHistoryResponse = {
    orderId: 'order-1',
    stockId: 'stock-1',
    symbol: 'AAPL',
    side: 'BUY',
    orderType: 'LIMIT',
    timeInForce: 'DAY',
    quantity: 10,
    filledQuantity: 0,
    limitPrice: 200,
    status: 'OPEN',
    fundingCurrency: 'USD',
    expiresAt: null,
    currency: 'USD',
    createdAt: '2026-12-28T10:00:00Z'
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });
    service = TestBed.inject(OrderService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should toggle isLoading and populate orders on loadOrders', () => {
    expect(service.isLoading()).toBe(false);

    service.loadOrders();
    expect(service.isLoading()).toBe(true);

    const req = httpMock.expectOne(`${environment.apiBaseURL}/orders`);
    expect(req.request.method).toBe('GET');
    req.flush([mockOrder]);

    expect(service.isLoading()).toBe(false);
    expect(service.orders()).toEqual([mockOrder]);
  });

  it('should keep isLoading false during silent loadOrders refresh', () => {
    service.loadOrders(true);
    expect(service.isLoading()).toBe(false);

    const req = httpMock.expectOne(`${environment.apiBaseURL}/orders`);
    req.flush([mockOrder]);

    expect(service.isLoading()).toBe(false);
    expect(service.orders()).toEqual([mockOrder]);
  });

  it('should reset orders and isLoading when loadOrders fails', () => {
    service.loadOrders();
    expect(service.isLoading()).toBe(true);

    const req = httpMock.expectOne(`${environment.apiBaseURL}/orders`);
    req.flush('Server error', { status: 500, statusText: 'Internal Server Error' });

    expect(service.isLoading()).toBe(false);
    expect(service.orders()).toEqual([]);
  });
});