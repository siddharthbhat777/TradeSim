import { ComponentFixture, TestBed } from '@angular/core/testing';
import { OrderTicket } from './order-ticket';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Stock } from '../../../../../models/stock';

describe('OrderTicket', () => {
  let component: OrderTicket;
  let fixture: ComponentFixture<OrderTicket>;

  const mockStock = { id: 's-1', symbol: 'AAPL', currentPrice: 150 } as Stock;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OrderTicket]
    }).compileComponents();

    fixture = TestBed.createComponent(OrderTicket);
    component = fixture.componentInstance;

    fixture.componentRef.setInput('stock', mockStock);
    fixture.componentRef.setInput('wallet', { multiCurrencyStatus: 'APPROVED', buckets: [{ currency: 'USD', availableBalance: 100 }] });
    fixture.componentRef.setInput('baseCurrency', 'INR');
    fixture.componentRef.setInput('supportedCurrencies', ['INR', 'USD']);
    fixture.componentRef.setInput('availableShares', 0);

    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should calculate financials correctly for BUY orders', () => {
    component.orderQuantity.set(2);
    component.orderType.set('LIMIT');
    component.limitPrice.set(100);

    const fins = component.financials();
    expect(fins.subtotalInStockCurrency).toBe(200);
    expect(fins.hasFunds).toBe(false);
    expect(fins.canReview).toBe(false);
  });

  it('should block SELL review when user holds zero shares', () => {
    component.orderSide.set('SELL');
    component.orderQuantity.set(1);

    const fins = component.financials();
    expect(fins.hasFunds).toBe(true);
    expect(fins.hasShares).toBe(false);
    expect(fins.canReview).toBe(false);
  });

  it('should allow SELL review with zero cash when available shares are sufficient', () => {
    fixture.componentRef.setInput('availableShares', 10);
    component.orderSide.set('SELL');
    component.orderQuantity.set(5);
    fixture.detectChanges();

    const fins = component.financials();
    expect(fins.hasFunds).toBe(true);
    expect(fins.hasShares).toBe(true);
    expect(fins.canReview).toBe(true);
  });

  it('should block SELL review when quantity exceeds available shares', () => {
    fixture.componentRef.setInput('availableShares', 5);
    component.orderSide.set('SELL');
    component.orderQuantity.set(6);
    fixture.detectChanges();

    expect(component.financials().hasShares).toBe(false);
    expect(component.financials().canReview).toBe(false);
  });

  it('should set order quantity to available shares on setMaxQuantity', () => {
    fixture.componentRef.setInput('availableShares', 25);
    component.setMaxQuantity();
    expect(component.orderQuantity()).toBe(25);
  });

  it('should emit review event', () => {
    const emitSpy = vi.spyOn(component.reviewOrder, 'emit');
    component.onReviewClick();
    expect(emitSpy).toHaveBeenCalledWith({
      orderSide: 'BUY',
      orderType: 'MARKET',
      timeInForce: 'DAY',
      orderQuantity: 1,
      limitPrice: 150,
      fundingCurrency: 'INR'
    });
  });
});