import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environment/environment';
import { skipInterceptors } from '../../shared/utils/http-context';
import { Exchange, ExchangeMarketClock } from '../../models/exchange';

@Injectable({
  providedIn: 'root'
})
export class ExchangeService {
  private readonly http = inject(HttpClient);
  private readonly exchangeURL = `${environment.apiBaseURL}/exchanges`;

  readonly selectedMarketExchangeId = signal<string | null>(null);

  getExchanges() {
    return this.http.get<Exchange[]>(this.exchangeURL, {
      context: skipInterceptors({ loader: true })
    });
  }

  createExchange(data: any) {
    return this.http.post<Exchange>(this.exchangeURL, data, {
      context: skipInterceptors({ loader: true, toast: true })
    });
  }

  getExchange(exchangeId: string) {
    return this.http.get<Exchange>(`${this.exchangeURL}/${exchangeId}`, {
      context: skipInterceptors({ loader: true })
    });
  }

  getMarketClock(exchangeId: string) {
    return this.http.get<ExchangeMarketClock>(`${this.exchangeURL}/${exchangeId}/market-clock`, {
      context: skipInterceptors({ loader: true })
    });
  }

  changeStatus(exchangeId: string, status: string) {
    return this.http.put<Exchange>(`${this.exchangeURL}/${exchangeId}/status`, { status }, {
      context: skipInterceptors({ loader: true, toast: true })
    });
  }
}