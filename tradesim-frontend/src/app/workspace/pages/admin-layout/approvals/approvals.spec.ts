import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { vi } from 'vitest';
import { Approvals } from './approvals';
import { ListingService } from '../../../../services/listing/listing-service';
import { IpoService } from '../../../../services/ipo/ipo-service';
import { WalletService } from '../../../../services/wallet/wallet-service';
import { UserService } from '../../../../services/user/user-service';
import { DataSyncService, SyncEvent } from '../../../../services/data-sync/data-sync-service';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { DialogService } from '../../../../shared/components/dialog/dialog.service';

describe('Approvals', () => {
  let component: Approvals;
  let fixture: ComponentFixture<Approvals>;
  let syncEvents$: Subject<SyncEvent>;
  let listingServiceMock: any;
  let ipoServiceMock: any;

  beforeAll(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation(query => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  beforeEach(async () => {
    syncEvents$ = new Subject<SyncEvent>();
    listingServiceMock = { getPendingExchangeRequests: vi.fn().mockReturnValue(of([])) };
    ipoServiceMock = {
      getPendingIpos: vi.fn().mockReturnValue(of([])),
      getReadyIpos: vi.fn().mockReturnValue(of([]))
    };

    await TestBed.configureTestingModule({
      imports: [Approvals],
      providers: [
        provideRouter([]),
        { provide: ListingService, useValue: listingServiceMock },
        { provide: IpoService, useValue: ipoServiceMock },
        { provide: WalletService, useValue: { getPendingMultiCurrencyRequests: vi.fn().mockReturnValue(of([])) } },
        { provide: UserService, useValue: { getAllUsers: vi.fn().mockReturnValue(of([])) } },
        { provide: DataSyncService, useValue: { syncEvents$ } },
        { provide: ToastService, useValue: { success: vi.fn(), danger: vi.fn() } },
        { provide: DialogService, useValue: { open: vi.fn() } }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(Approvals);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should filter out processed listings', () => {
    component.listings.set([{ id: 'list-1' } as any, { id: 'list-2' } as any]);
    component.onListingProcessed('list-1');
    expect(component.listings().length).toBe(1);
    expect(component.listings()[0].id).toBe('list-2');
  });

  it('should filter out processed pending IPOs', () => {
    component.iposPending.set([{ id: 'ipo-1' } as any, { id: 'ipo-2' } as any]);
    component.onIpoProcessed('ipo-1');
    expect(component.iposPending().length).toBe(1);
    expect(component.iposPending()[0].id).toBe('ipo-2');
  });

  it('should filter out finalized IPOs', () => {
    component.iposReady.set([{ id: 'ipo-1' } as any, { id: 'ipo-2' } as any]);
    component.onIpoFinalized('ipo-1');
    expect(component.iposReady().length).toBe(1);
    expect(component.iposReady()[0].id).toBe('ipo-2');
  });

  it('should filter out processed wallets', () => {
    component.wallets.set([{ id: 'wal-1' } as any, { id: 'wal-2' } as any]);
    component.onWalletProcessed('wal-1');
    expect(component.wallets().length).toBe(1);
    expect(component.wallets()[0].id).toBe('wal-2');
  });

  it('should silently reload data when admin sync event arrives', () => {
    listingServiceMock.getPendingExchangeRequests.mockClear();

    syncEvents$.next({ type: 'LISTING_UPDATE' });

    expect(listingServiceMock.getPendingExchangeRequests).toHaveBeenCalledTimes(1);
  });

  it('should refresh ready IPOs when switching to IPO tab', () => {
    ipoServiceMock.getReadyIpos.mockClear();

    component.tabControl.setValue('IPO');

    expect(ipoServiceMock.getReadyIpos).toHaveBeenCalledTimes(1);
  });
});