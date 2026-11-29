import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { RxStomp } from '@stomp/rx-stomp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataSyncService, SyncEvent } from './data-sync-service';
import { AuthService } from '../auth/auth-service';

describe('DataSyncService', () => {
  let service: DataSyncService;
  let authServiceMock: { getAccessToken: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    authServiceMock = {
      getAccessToken: vi.fn().mockReturnValue('mock-token')
    };

    TestBed.configureTestingModule({
      providers: [
        DataSyncService,
        { provide: AuthService, useValue: authServiceMock }
      ]
    });

    service = TestBed.inject(DataSyncService);
  });

  afterEach(() => {
    service.disconnect();
    vi.restoreAllMocks();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should not connect when access token is missing', () => {
    authServiceMock.getAccessToken.mockReturnValue(null);
    const activateSpy = vi.spyOn(RxStomp.prototype, 'activate').mockImplementation(() => { });

    service.connect();

    expect(activateSpy).not.toHaveBeenCalled();
  });

  it('should connect, watch admin-sync topic, and emit sync events', () => {
    const messageSubject = new Subject<{ body: string }>();
    const configureSpy = vi.spyOn(RxStomp.prototype, 'configure').mockImplementation(() => { });
    const activateSpy = vi.spyOn(RxStomp.prototype, 'activate').mockImplementation(() => { });
    const watchSpy = vi.spyOn(RxStomp.prototype, 'watch').mockReturnValue(messageSubject.asObservable() as any);
    vi.spyOn(RxStomp.prototype, 'deactivate').mockResolvedValue(undefined);

    const received: SyncEvent[] = [];
    service.syncEvents$.subscribe(event => received.push(event));

    service.connect();

    expect(configureSpy).toHaveBeenCalled();
    expect(activateSpy).toHaveBeenCalled();
    expect(watchSpy).toHaveBeenCalledWith('/topic/admin-sync');

    messageSubject.next({ body: JSON.stringify({ type: 'LISTING_UPDATE' }) });

    expect(received).toEqual([{ type: 'LISTING_UPDATE' }]);
  });

  it('should deactivate stomp client on disconnect', () => {
    vi.spyOn(RxStomp.prototype, 'configure').mockImplementation(() => { });
    vi.spyOn(RxStomp.prototype, 'activate').mockImplementation(() => { });
    vi.spyOn(RxStomp.prototype, 'watch').mockReturnValue(new Subject().asObservable() as any);
    const deactivateSpy = vi.spyOn(RxStomp.prototype, 'deactivate').mockResolvedValue(undefined);

    service.connect();
    service.disconnect();

    expect(deactivateSpy).toHaveBeenCalled();
  });
});