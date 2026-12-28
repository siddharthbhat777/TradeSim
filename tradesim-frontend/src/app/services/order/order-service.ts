import { Injectable, signal, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environment/environment';
import { skipInterceptors } from '../../shared/utils/http-context';
import { Observable, Subscription } from 'rxjs';
import { OrderHistoryResponse, OrderRequest, OrderEstimateResponse } from '../../models/order';

@Injectable({
  providedIn: 'root'
})
export class OrderService {
  private http = inject(HttpClient);
  private readonly ordersURL = `${environment.apiBaseURL}/orders`;

  private orderState = signal<OrderHistoryResponse[]>([]);
  public readonly orders = this.orderState.asReadonly();

  private loadingState = signal<boolean>(false);
  public readonly isLoading = this.loadingState.asReadonly();

  private loadOrdersSub?: Subscription;

  loadOrders(silent = false): void {
    this.loadOrdersSub?.unsubscribe();

    if (!silent) {
      this.loadingState.set(true);
    }

    this.loadOrdersSub = this.http.get<OrderHistoryResponse[]>(this.ordersURL, {
      context: skipInterceptors({ loader: true })
    }).subscribe({
      next: (data) => {
        this.orderState.set(data);
        this.loadingState.set(false);
      },
      error: () => {
        this.orderState.set([]);
        this.loadingState.set(false);
      }
    });
  }

  estimateOrder(request: OrderRequest): Observable<OrderEstimateResponse> {
    return this.http.post<OrderEstimateResponse>(`${this.ordersURL}/estimate`, request, {
      context: skipInterceptors({ loader: true, toast: true })
    });
  }

  createOrder(request: OrderRequest): Observable<unknown> {
    return this.http.post(`${this.ordersURL}/create`, request, {
      context: skipInterceptors({ loader: true })
    });
  }

  cancelOrder(orderId: string): Observable<void> {
    return this.http.delete<void>(`${this.ordersURL}/${orderId}/cancel`, {
      context: skipInterceptors({ loader: true, toast: true })
    });
  }
}