import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Team } from './team';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, Subject } from 'rxjs';
import { FormBuilder } from '@angular/forms';
import { CompanyService } from '../../../../services/company/company-service';
import { UserService } from '../../../../services/user/user-service';
import { StockService } from '../../../../services/stock/stock-service';
import { PositionService } from '../../../../services/position/position-service';
import { NotificationService } from '../../../../services/notification/notification-service';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { DialogService } from '../../../../shared/components/dialog/dialog.service';
import { AppNotification } from '../../../../models/notification';
import { describe, it, expect, beforeEach, vi } from 'vitest';

class ResizeObserverMock {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

describe('Team', () => {
  let component: Team;
  let fixture: ComponentFixture<Team>;
  let companyServiceSpy: any;
  let userServiceSpy: any;
  let stockServiceSpy: any;
  let positionServiceSpy: any;
  let toastServiceSpy: any;
  let dialogServiceSpy: any;
  let notificationEvents$: Subject<AppNotification>;

  const mockProfile = {
    id: 'usr-1',
    fullName: 'Primary User',
    email: 'primary@test.com',
    role: 'COMPANY_REPRESENTATIVE'
  };

  const mockReps = [
    {
      id: 'assignment-1',
      companyId: 'cmp-1',
      userId: 'usr-1',
      fullName: 'Primary User',
      email: 'primary@test.com',
      assignmentRole: 'PRIMARY_CONTACT',
      status: 'ACTIVE'
    },
    {
      id: 'assignment-2',
      companyId: 'cmp-1',
      userId: 'usr-2',
      fullName: 'Manager User',
      email: 'manager@test.com',
      assignmentRole: 'MANAGER',
      status: 'ACTIVE'
    }
  ];

  const mockEligibleUsers = [
    {
      id: 'usr-1',
      fullName: 'Primary User',
      username: 'primary',
      email: 'primary@test.com',
      accountStatus: 'ACTIVE'
    },
    {
      id: 'usr-3',
      fullName: 'New Rep',
      username: 'newrep',
      email: 'newrep@test.com',
      accountStatus: 'ACTIVE'
    }
  ];

  beforeEach(async () => {
    vi.stubGlobal('matchMedia', vi.fn().mockImplementation(query => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })));

    vi.stubGlobal('ResizeObserver', ResizeObserverMock);

    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockImplementation(() => Promise.resolve()),
      },
    });

    notificationEvents$ = new Subject<AppNotification>();

    companyServiceSpy = {
      getCompany: vi.fn().mockReturnValue(of({ id: 'cmp-1', name: 'NovaGrid Technologies Ltd', code: 'NOVAGRID' })),
      getRepresentatives: vi.fn().mockReturnValue(of(mockReps)),
      getEligibleRepresentatives: vi.fn().mockReturnValue(of(mockEligibleUsers)),
      assignRepresentative: vi.fn().mockReturnValue(of({})),
      revokeRepresentative: vi.fn().mockReturnValue(of({})),
      transferPrimaryContact: vi.fn().mockReturnValue(of({}))
    };

    userServiceSpy = {
      getProfile: vi.fn().mockReturnValue(of(mockProfile))
    };

    stockServiceSpy = {
      getStocks: vi.fn().mockReturnValue(of([
        { id: 'stk-1', symbol: 'NOVAGRID', companyName: 'NovaGrid Technologies Ltd' }
      ]))
    };

    positionServiceSpy = {
      getPositions: vi.fn().mockReturnValue(of([
        { stockId: 'stk-1', symbol: 'NOVAGRID', quantity: 30000, lockedQuantity: 0 }
      ]))
    };

    toastServiceSpy = {
      success: vi.fn(),
      danger: vi.fn()
    };

    dialogServiceSpy = {
      open: vi.fn().mockImplementation((config: any) => {
        if (config.onPrimary) config.onPrimary();
      })
    };

    await TestBed.configureTestingModule({
      imports: [Team],
      providers: [
        FormBuilder,
        { provide: CompanyService, useValue: companyServiceSpy },
        { provide: UserService, useValue: userServiceSpy },
        { provide: StockService, useValue: stockServiceSpy },
        { provide: PositionService, useValue: positionServiceSpy },
        { provide: NotificationService, useValue: { notificationEvents$ } },
        { provide: ToastService, useValue: toastServiceSpy },
        { provide: DialogService, useValue: dialogServiceSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ companyId: 'cmp-1' })),
            parent: { snapshot: { paramMap: convertToParamMap({ companyId: 'cmp-1' }) } },
            snapshot: { paramMap: convertToParamMap({}) }
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(Team);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load team data, role info, and company shares on init', () => {
    expect(component.companyId()).toBe('cmp-1');
    expect(companyServiceSpy.getRepresentatives).toHaveBeenCalledWith('cmp-1');
    expect(companyServiceSpy.getEligibleRepresentatives).toHaveBeenCalled();
    expect(component.representatives().length).toBe(2);
    expect(component.eligibleUsers().length).toBe(2);
    expect(component.isPrimaryContact()).toBe(true);
    expect(component.myRoleLabel()).toBe('Primary Contact');
    expect(component.myCompanyShares()).toBe(30000);
    expect(component.activeRepsCount()).toBe(2);
  });

  it('should pin the logged-in user to the top even when they are a manager', () => {
    component.currentUserProfile.set({ ...mockProfile, id: 'usr-2', fullName: 'Manager User' } as any);

    const ordered = component.displayedRepresentatives();
    expect(ordered[0].userId).toBe('usr-2');
    expect(component.isCurrentUser('usr-2')).toBe(true);
    expect(component.myRoleLabel()).toBe('Manager');
  });

  it('should filter representatives by search query', () => {
    component.searchQuery.set('manager');

    const filtered = component.displayedRepresentatives();
    expect(filtered.length).toBe(1);
    expect(filtered[0].userId).toBe('usr-2');
  });

  it('should reload team on COMPANY_UPDATE unless access was revoked', () => {
    companyServiceSpy.getRepresentatives.mockClear();

    notificationEvents$.next({
      id: 'n-1',
      message: 'Primary contact transferred',
      referenceId: 'cmp-1',
      actionUrl: '/app/representative/cmp-1/team',
      type: 'COMPANY_UPDATE',
      isRead: false,
      createdAt: '2026-11-28T00:00:00Z'
    });

    expect(companyServiceSpy.getRepresentatives).toHaveBeenCalledTimes(1);

    companyServiceSpy.getRepresentatives.mockClear();

    notificationEvents$.next({
      id: 'n-2',
      message: 'Revoked',
      referenceId: 'assignment-1',
      actionUrl: '/app/portfolio',
      type: 'COMPANY_UPDATE',
      isRead: false,
      createdAt: '2026-11-28T00:00:00Z'
    });

    expect(companyServiceSpy.getRepresentatives).not.toHaveBeenCalled();
  });

  it('should format available user options and mark correctly', () => {
    const options = component.availableUsersOptions();
    expect(options.length).toBe(2);

    const assignedOption = options.find(o => o.value === 'usr-1');
    expect(assignedOption?.isEligible).toBe(false);
    expect(assignedOption?.statusText).toBe('Already Assigned');

    const eligibleOption = options.find(o => o.value === 'usr-3');
    expect(eligibleOption?.isEligible).toBe(true);
    expect(eligibleOption?.statusText).toBe('Eligible');
  });

  it('should open and close add modal', () => {
    component.openAddModal();
    expect(component.showAddModal()).toBe(true);

    component.closeAddModal();
    expect(component.showAddModal()).toBe(false);
  });

  it('should submit add representative', () => {
    component.addRepForm.setValue({ userId: 'usr-3' });
    component.submitAddRep();

    expect(companyServiceSpy.assignRepresentative).toHaveBeenCalledWith('cmp-1', 'usr-3');
    expect(toastServiceSpy.success).toHaveBeenCalled();
  });

  it('should trigger transfer confirmation dialog', () => {
    component.confirmTransfer('usr-2', 'Manager User');

    expect(dialogServiceSpy.open).toHaveBeenCalled();
    expect(companyServiceSpy.transferPrimaryContact).toHaveBeenCalledWith('cmp-1', 'usr-2');
  });

  it('should trigger revoke confirmation dialog', () => {
    component.confirmRevoke('usr-2', 'Manager User');

    expect(dialogServiceSpy.open).toHaveBeenCalled();
    expect(companyServiceSpy.revokeRepresentative).toHaveBeenCalledWith('cmp-1', 'usr-2');
  });

  it('should copy user id to clipboard', async () => {
    component.copyId('usr-123');
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('usr-123');
  });
});