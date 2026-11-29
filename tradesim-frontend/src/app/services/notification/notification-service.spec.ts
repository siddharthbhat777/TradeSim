import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Subject } from 'rxjs';
import { RxStomp } from '@stomp/rx-stomp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationService } from './notification-service';
import { AuthService } from '../auth/auth-service';
import { environment } from '../../../environment/environment';
import { AppNotification } from '../../models/notification';

describe('NotificationService', () => {
  let service: NotificationService;
  let httpMock: HttpTestingController;
  let authServiceMock: { getAccessToken: ReturnType<typeof vi.fn> };

  const sampleNotification: AppNotification = {
    id: 'notif-1',
    message: 'Your order was filled.',
    referenceId: 'ord-1',
    actionUrl: '/app/order',
    type: 'ORDER_FILLED',
    isRead: false,
    createdAt: '2026-11-28T00:00:00Z'
  };

  beforeEach(() => {
    authServiceMock = {
      getAccessToken: vi.fn().mockReturnValue('mock-token')
    };

    TestBed.configureTestingModule({
      providers: [
        NotificationService,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: authServiceMock }
      ]
    });

    service = TestBed.inject(NotificationService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    service.disconnect();
    vi.restoreAllMocks();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should fetch history and compute unread count', () => {
    service.fetchHistory().subscribe();

    const req = httpMock.expectOne(`${environment.apiBaseURL}/notifications`);
    expect(req.request.method).toBe('GET');
    req.flush([
      sampleNotification,
      { ...sampleNotification, id: 'notif-2', isRead: true }
    ]);

    expect(service.notifications().length).toBe(2);
    expect(service.unreadCount()).toBe(1);
  });

  it('should mark notification as read optimistically and call API', () => {
    service.notifications.set([sampleNotification]);

    service.markAsRead('notif-1');

    expect(service.notifications()[0].isRead).toBe(true);
    expect(service.unreadCount()).toBe(0);

    const req = httpMock.expectOne(`${environment.apiBaseURL}/notifications/notif-1/read`);
    expect(req.request.method).toBe('PUT');
    req.flush(null);
  });

  it('should clear all notifications and call API', () => {
    service.notifications.set([sampleNotification]);

    service.clearAll();

    expect(service.notifications().length).toBe(0);

    const req = httpMock.expectOne(`${environment.apiBaseURL}/notifications/clear`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });

  it('should emit notification on triggerEvent', () => {
    const received: AppNotification[] = [];
    service.notificationEvents$.subscribe(event => received.push(event));

    service.triggerEvent(sampleNotification);

    expect(received).toEqual([sampleNotification]);
  });

  it('should connect to alerts queue and prepend incoming notifications', () => {
    const messageSubject = new Subject<{ body: string }>();
    vi.spyOn(RxStomp.prototype, 'configure').mockImplementation(() => { });
    vi.spyOn(RxStomp.prototype, 'activate').mockImplementation(() => { });
    const watchSpy = vi.spyOn(RxStomp.prototype, 'watch').mockReturnValue(messageSubject.asObservable() as any);
    vi.spyOn(RxStomp.prototype, 'deactivate').mockResolvedValue(undefined);

    const events: AppNotification[] = [];
    service.notificationEvents$.subscribe(e => events.push(e));

    service.connect();

    expect(watchSpy).toHaveBeenCalledWith('/user/queue/alerts');

    messageSubject.next({ body: JSON.stringify(sampleNotification) });

    expect(service.notifications()).toEqual([sampleNotification]);
    expect(service.unreadCount()).toBe(1);
    expect(events).toEqual([sampleNotification]);
  });

  it('should clear notifications on disconnect', () => {
    service.notifications.set([sampleNotification]);
    service.disconnect();
    expect(service.notifications()).toEqual([]);
  });
});