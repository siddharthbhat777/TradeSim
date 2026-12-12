import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CompanyDetails } from './company-details';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, ActivatedRoute, Router } from '@angular/router';
import { ToastService } from '../../../../../shared/components/toast/toast.service';
import { DialogService } from '../../../../../shared/components/dialog/dialog.service';
import { CompanyService } from '../../../../../services/company/company-service';
import { UserService } from '../../../../../services/user/user-service';
import { of } from 'rxjs';
import { vi } from 'vitest';

describe('CompanyDetails', () => {
  let component: CompanyDetails;
  let fixture: ComponentFixture<CompanyDetails>;
  let toastMock: { success: ReturnType<typeof vi.fn>; danger: ReturnType<typeof vi.fn>; info: ReturnType<typeof vi.fn> };
  let router: Router;

  beforeEach(async () => {
    toastMock = {
      success: vi.fn(),
      danger: vi.fn(),
      info: vi.fn()
    };

    await TestBed.configureTestingModule({
      imports: [CompanyDetails],
      providers: [
        provideHttpClient(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: {
                get: () => 'test-company-id'
              }
            }
          }
        },
        {
          provide: CompanyService,
          useValue: {
            getCompany: () => of({ id: 'test-company-id', name: 'Test Company', code: 'TST', country: 'US', status: 'ACTIVE' }),
            getRepresentatives: () => of([]),
            changeStatus: () => of({}),
            assignRepresentative: () => of({}),
            transferPrimaryContact: () => of({}),
            revokeRepresentative: () => of({})
          }
        },
        {
          provide: UserService,
          useValue: {
            getAllUsers: () => of([])
          }
        },
        { provide: ToastService, useValue: toastMock },
        {
          provide: DialogService,
          useValue: {
            open: () => { }
          }
        }
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(CompanyDetails);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show info toast instead of navigating when user is hidden by visibility mode', () => {
    const navigateSpy = vi.spyOn(router, 'navigate');

    component.goToUser({
      id: 'assign-1',
      companyId: 'test-company-id',
      userId: 'hidden-bot-id',
      fullName: 'Bot Co-Worker',
      email: 'bot@agents.tradesim.bot',
      assignedByUserId: 'admin-1',
      assignmentRole: 'PRIMARY_CONTACT',
      status: 'ACTIVE',
      revokedAt: null,
      revokedByUserId: null
    });

    expect(toastMock.info).toHaveBeenCalledWith('This user is hidden by the current visibility mode.');
    expect(navigateSpy).not.toHaveBeenCalled();
  });
});