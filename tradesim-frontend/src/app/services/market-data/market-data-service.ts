import { inject, Injectable, signal } from '@angular/core';
import { RxStomp } from '@stomp/rx-stomp';
import { Subscription } from 'rxjs';
import { AuthService } from '../auth/auth-service';
import { environment } from '../../../environment/environment';
import { IndexTickEvent, StockTickEvent } from '../../models/candle';

@Injectable({
  providedIn: 'root'
})
export class MarketDataService {
  private readonly authService = inject(AuthService);

  private rxStomp: RxStomp | null = null;
  private stockSub?: Subscription;
  private indexSub?: Subscription;

  private readonly _latestStockTick = signal<StockTickEvent | null>(null);
  private readonly _latestIndexTick = signal<IndexTickEvent | null>(null);

  readonly latestStockTick = this._latestStockTick.asReadonly();
  readonly latestIndexTick = this._latestIndexTick.asReadonly();

  connect(): void {
    if (this.rxStomp) return;

    const token = this.authService.getAccessToken();
    if (!token) return;

    this.rxStomp = new RxStomp();
    const wsUrl = environment.apiBaseURL.replace(/^http/, 'ws') + '/ws';

    this.rxStomp.configure({
      brokerURL: wsUrl,
      connectHeaders: {
        Authorization: `Bearer ${token}`
      },
      heartbeatIncoming: 0,
      heartbeatOutgoing: 20000,
      reconnectDelay: 5000
    });

    this.rxStomp.activate();

    this.stockSub = this.rxStomp.watch('/topic/market-ticks').subscribe((message) => {
      const payload: StockTickEvent = JSON.parse(message.body);
      this._latestStockTick.set(payload);
    });

    this.indexSub = this.rxStomp.watch('/topic/index-ticks').subscribe((message) => {
      const payload: IndexTickEvent = JSON.parse(message.body);
      this._latestIndexTick.set(payload);
    });
  }

  disconnect(): void {
    this.stockSub?.unsubscribe();
    this.indexSub?.unsubscribe();
    this.rxStomp?.deactivate();
    this.rxStomp = null;
    this._latestStockTick.set(null);
    this._latestIndexTick.set(null);
  }
}