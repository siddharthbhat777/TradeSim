import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environment/environment';
import { skipInterceptors } from '../../shared/utils/http-context';
import { Stock } from '../../models/stock';
import { CandleInterval, CandleResponse } from '../../models/candle';

@Injectable({
  providedIn: 'root'
})
export class StockService {
  private readonly http = inject(HttpClient);
  private readonly stocksURL = `${environment.apiBaseURL}/stocks`;

  getStocks() {
    return this.http.get<Stock[]>(this.stocksURL, {
      context: skipInterceptors({ loader: true })
    });
  }

  getSectors() {
    return this.http.get<string[]>(`${this.stocksURL}/sectors`, {
      context: skipInterceptors({ loader: true })
    });
  }

  getStock(id: string) {
    return this.http.get<Stock>(`${this.stocksURL}/${id}`, {
      context: skipInterceptors({ loader: true })
    });
  }

  getStockCandles(stockId: string, interval: CandleInterval = 'ONE_DAY', limit = 200) {
    const params = new HttpParams()
      .set('interval', interval)
      .set('limit', limit);

    return this.http.get<CandleResponse[]>(`${this.stocksURL}/${stockId}/candles`, {
      params,
      context: skipInterceptors({ loader: true })
    });
  }

  changeStockStatus(stockId: string, status: string) {
    return this.http.put<Stock>(`${this.stocksURL}/change/${stockId}/status`, { status }, {
      context: skipInterceptors({ loader: true, toast: true })
    });
  }
}