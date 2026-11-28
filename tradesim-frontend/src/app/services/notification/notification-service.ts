import { computed, inject, Injectable, signal, NgZone } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RxStomp } from '@stomp/rx-stomp';
import { Subject, Subscription } from 'rxjs';
import { tap } from 'rxjs/operators';
import { AuthService } from '../auth/auth-service';
import { environment } from '../../../environment/environment';
import { AppNotification } from '../../models/notification';
import { skipInterceptors } from '../../shared/utils/http-context';

@Injectable({
  providedIn: 'root'
})
export class NotificationService {
  private readonly authService = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly ngZone = inject(NgZone);

  private rxStomp: RxStomp | null = null;
  private topicSubscription?: Subscription;

  readonly notifications = signal<AppNotification[]>([]);
  readonly unreadCount = computed(() => this.notifications().filter(n => !n.isRead).length);
  readonly notificationEvents$ = new Subject<AppNotification>();

  private readonly apiUrl = `${environment.apiBaseURL}/notifications`;

  fetchHistory() {
    return this.http.get<AppNotification[]>(this.apiUrl, {
      context: skipInterceptors({ loader: true, toast: true })
    }).pipe(
      tap((history) => {
        this.notifications.set(history);
      })
    );
  }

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
      reconnectDelay: 5000,
    });

    this.rxStomp.activate();

    this.topicSubscription = this.rxStomp.watch('/user/queue/alerts').subscribe((message) => {
      this.ngZone.run(() => {
        const payload: AppNotification = JSON.parse(message.body);
        this.notifications.update(prev => [payload, ...prev]);
        this.notificationEvents$.next(payload);
      });
    });
  }

  disconnect(): void {
    this.topicSubscription?.unsubscribe();
    this.rxStomp?.deactivate();
    this.rxStomp = null;
    this.notifications.set([]);
  }

  triggerEvent(notif: AppNotification): void {
    this.notificationEvents$.next(notif);
  }

  markAsRead(id: string) {
    this.notifications.update(prev =>
      prev.map(n => n.id === id ? { ...n, isRead: true } : n)
    );
    return this.http.put(`${this.apiUrl}/${id}/read`, {}, {
      context: skipInterceptors({ loader: true, toast: true })
    }).subscribe();
  }

  clearAll() {
    this.notifications.set([]);
    return this.http.delete(`${this.apiUrl}/clear`, {
      context: skipInterceptors({ loader: true, toast: true })
    }).subscribe();
  }
}