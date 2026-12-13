import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Card } from '../../../../../shared/components/card/card';
import { Table, TableColumn, TableCellDirective, TableExpandedRowDirective } from '../../../../../shared/components/table/table';
import { Badge } from '../../../../../shared/components/badge/badge';
import { Button } from '../../../../../shared/components/button/button';
import { Modal } from '../../../../../shared/components/modal/modal';
import { CustomInput } from '../../../../../shared/components/input/input';
import { InputDirective } from '../../../../../shared/directives/input';
import { EmptyState } from '../../../../../shared/components/empty-state/empty-state';
import { SegmentedControl, SegmentOption } from '../../../../../shared/components/segmented-control/segmented-control';
import { ToastService } from '../../../../../shared/components/toast/toast.service';
import { DialogService } from '../../../../../shared/components/dialog/dialog.service';
import { FormatCurrencyPipe } from '../../../../../shared/pipes/format-currency-pipe';
import { TimeAgoPipe } from '../../../../../shared/pipes/time-ago-pipe';
import { IpoService } from '../../../../../services/ipo/ipo-service';
import { IpoOfferResponse } from '../../../../../models/ipo';

export type IpoApprovalSubTab = 'PENDING' | 'READY';

@Component({
  selector: 'app-ipo-approvals',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    ReactiveFormsModule,
    Card,
    Table,
    TableCellDirective,
    TableExpandedRowDirective,
    Badge,
    Button,
    Modal,
    CustomInput,
    InputDirective,
    EmptyState,
    SegmentedControl,
    FormatCurrencyPipe,
    TimeAgoPipe
  ],
  templateUrl: './ipo-approvals.html',
  styleUrl: './ipo-approvals.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class IpoApprovals {
  readonly pendingData = input.required<IpoOfferResponse[]>();
  readonly readyData = input.required<IpoOfferResponse[]>();
  readonly isLoading = input.required<boolean>();
  readonly processed = output<string>();
  readonly finalized = output<string>();
  readonly readyTabSelected = output<void>();

  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(DialogService);
  private readonly ipoService = inject(IpoService);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly router = inject(Router, { optional: true });
  private readonly destroyRef = inject(DestroyRef);

  private hasResolvedInitialTab = false;

  readonly isProcessing = signal(false);
  readonly activeTab = signal<IpoApprovalSubTab>('PENDING');

  readonly tabOptions = computed<SegmentOption<IpoApprovalSubTab>[]>(() => [
    { label: 'Pending Review', value: 'PENDING', badgeCount: this.pendingData().length },
    { label: 'Ready for Allotment', value: 'READY', badgeCount: this.readyData().length }
  ]);

  readonly pendingColumns = signal<TableColumn<IpoOfferResponse>[]>([
    { key: 'symbol', header: 'Symbol' },
    { key: 'issuePrice', header: 'Issue Price', align: 'right' },
    { key: 'sharesPerAllottee', header: 'Shares/Allottee', align: 'right' },
    { key: 'totalSharesOffered', header: 'Total Offered', align: 'right' },
    { key: 'status', header: 'Status' },
    { key: 'createdAt', header: 'Date Submitted' },
    { key: 'actions', header: '', align: 'right', width: '180px' }
  ]);

  readonly readyColumns = signal<TableColumn<IpoOfferResponse>[]>([
    { key: 'symbol', header: 'Symbol' },
    { key: 'issuePrice', header: 'Issue Price', align: 'right' },
    { key: 'totalSharesOffered', header: 'Total Offered', align: 'right' },
    { key: 'subscriptionEndAt', header: 'Ended At' },
    { key: 'status', header: 'Status' },
    { key: 'actions', header: '', align: 'right', width: '120px' }
  ]);

  readonly showRejectModal = signal(false);
  readonly rejectId = signal<string | null>(null);

  readonly rejectForm = this.fb.nonNullable.group({
    reason: ['', [Validators.required, Validators.maxLength(500)]]
  });

  constructor() {
    const initialSubTab = this.parseSubTab(this.route?.snapshot?.queryParamMap?.get('subTab'));
    if (initialSubTab) {
      this.activeTab.set(initialSubTab);
      this.hasResolvedInitialTab = true;
    }

    this.route?.queryParams.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const subTab = this.parseSubTab(params['subTab']);
      if (subTab) {
        this.hasResolvedInitialTab = true;
        if (this.activeTab() !== subTab) {
          this.activeTab.set(subTab);
        }
      }
    });

    effect(() => {
      const loading = this.isLoading();
      const pendingCount = this.pendingData().length;
      const readyCount = this.readyData().length;

      if (loading || this.hasResolvedInitialTab) {
        return;
      }

      untracked(() => {
        this.hasResolvedInitialTab = true;
        if (pendingCount === 0 && readyCount > 0) {
          this.activeTab.set('READY');
        }
      });
    });
  }

  onTabChange(tab: IpoApprovalSubTab): void {
    if (!tab) return;
    this.hasResolvedInitialTab = true;
    this.activeTab.set(tab);
    if (tab === 'READY') {
      this.readyTabSelected.emit();
    }

    if (this.router && this.route) {
      const currentParam = this.parseSubTab(this.route.snapshot?.queryParamMap?.get('subTab'));
      if (currentParam !== tab) {
        this.router.navigate([], {
          relativeTo: this.route,
          queryParams: { subTab: tab },
          queryParamsHandling: 'merge',
          replaceUrl: true
        });
      }
    }
  }

  confirmApprove(id: string): void {
    this.dialog.open({
      title: 'Approve IPO Offer',
      message: 'Are you sure you want to approve this IPO offer? This will open the subscription window for retail investors.',
      primaryLabel: 'Approve IPO',
      secondaryLabel: 'Cancel',
      primaryVariant: 'success',
      onPrimary: () => {
        this.isProcessing.set(true);
        this.ipoService.approveIpoOffer(id).subscribe({
          next: () => {
            this.isProcessing.set(false);
            this.toast.success('IPO offer approved successfully.');
            this.processed.emit(id);
          },
          error: () => this.isProcessing.set(false)
        });
      }
    });
  }

  confirmFinalize(id: string): void {
    this.dialog.open({
      title: 'Finalize & Allot IPO',
      message: 'Are you sure you want to finalize this IPO? This will trigger the allotment algorithm, lock in winning subscribers, refund others, and immediately activate the stock for market trading.',
      primaryLabel: 'Finalize IPO',
      secondaryLabel: 'Cancel',
      primaryVariant: 'primary',
      onPrimary: () => {
        this.isProcessing.set(true);
        this.ipoService.finalizeIpoOffer(id).subscribe({
          next: () => {
            this.isProcessing.set(false);
            this.toast.success('IPO finalized and stock activated successfully.');
            this.finalized.emit(id);
          },
          error: () => this.isProcessing.set(false)
        });
      }
    });
  }

  openRejectModal(id: string): void {
    this.rejectId.set(id);
    this.rejectForm.reset();
    this.showRejectModal.set(true);
  }

  closeRejectModal(): void {
    this.showRejectModal.set(false);
    this.rejectId.set(null);
    this.rejectForm.reset();
  }

  submitRejection(): void {
    if (this.rejectForm.invalid) {
      this.rejectForm.markAllAsTouched();
      return;
    }

    const id = this.rejectId();
    if (!id) return;

    this.isProcessing.set(true);
    this.ipoService.rejectIpoOffer(id, this.rejectForm.controls.reason.value).subscribe({
      next: () => {
        this.isProcessing.set(false);
        this.closeRejectModal();
        this.toast.success('IPO offer rejected successfully.');
        this.processed.emit(id);
      },
      error: () => this.isProcessing.set(false)
    });
  }

  private parseSubTab(value: string | null | undefined): IpoApprovalSubTab | null {
    if (!value) return null;
    const normalized = value.toUpperCase();
    return normalized === 'PENDING' || normalized === 'READY' ? normalized : null;
  }
}