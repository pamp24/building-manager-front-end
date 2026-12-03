import { SubscriptionAnalyticsComponent } from 'src/app/theme/shared/components/subscription-analytics/subscription-analytics.component';
import { Component, OnInit, OnDestroy, DestroyRef, TemplateRef, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormBuilder, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, forkJoin, Subscription } from 'rxjs';
import { NgbModal, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';
import { SharedModule } from 'src/app/theme/shared/shared.module';
import { UiLocaleService } from 'src/app/theme/shared/service/ui-locale.service';
import { UserService } from 'src/app/theme/shared/service/user.service';
import { AdminUserDTO } from 'src/app/theme/shared/models/adminUserDTO';
import { PricingService, PricingCatalog, planName, price } from 'src/app/theme/shared/service/pricing.service';
import {
  AdminFinanceService,
  SubscriptionOverview,
  SubscriptionAnalytics,
  SubscriptionRow,
  SubscriptionReceiptRow,
  subscriptionStatus
} from 'src/app/theme/shared/service/admin-finance.service';

@Component({
  selector: 'app-admin-finance-panel',
  imports: [SharedModule, RouterLink, SubscriptionAnalyticsComponent],
  templateUrl: './admin-finance-panel.component.html',
  styleUrl: './admin-finance-panel.component.scss'
})
export class AdminFinancePanelComponent implements OnInit, OnDestroy {
  private readonly api = inject(AdminFinanceService);
  private readonly pricing = inject(PricingService);
  private readonly users = inject(UserService);
  private readonly locale = inject(UiLocaleService);
  private readonly modal = inject(NgbModal);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  readonly today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Athens' });
  year = Number(this.today.slice(0, 4));
  overview: SubscriptionOverview | null = null;
  analytics: SubscriptionAnalytics | null = null;
  planAnalytics(id: string) {
    return this.analytics?.plans.find((plan) => plan.planId === id);
  }
  catalog: PricingCatalog | null = null;
  subscriptions: SubscriptionRow[] = [];
  receipts: SubscriptionReceiptRow[] = [];
  customers: AdminUserDTO[] = [];
  loading = true;
  listLoading = false;
  receiptsLoading = false;
  saving = false;
  customersLoading = false;
  error = '';
  listError = '';
  receiptsError = '';
  formError = '';
  success = '';
  search = '';
  status = '';
  plan = '';
  page = 1;
  receiptPage = 1;
  total = 0;
  receiptTotal = 0;
  selected: SubscriptionRow | null = null;
  editingId: number | null = null;
  private dialog?: NgbModalRef;
  private overviewRequest?: Subscription;
  private listRequest?: Subscription;
  private receiptsRequest?: Subscription;
  private createKey = crypto.randomUUID();
  private receiptKey = crypto.randomUUID();
  readonly planName = planName;
  readonly statusLabel = subscriptionStatus;
  readonly createForm = this.fb.nonNullable.group({
    customerId: [0, [Validators.min(1)]],
    planId: ['INDIVIDUAL_PLUS', Validators.required],
    cycle: ['MONTHLY', Validators.required],
    buildings: [1, [Validators.required, Validators.min(1), Validators.max(100000), Validators.pattern(/^\d+$/)]],
    apartments: [5, [Validators.required, Validators.min(1), Validators.max(100000), Validators.pattern(/^\d+$/)]],
    startDate: [this.today, Validators.required],
    customPrice: [null as number | null, [Validators.min(0), Validators.max(100000000), Validators.pattern(/^\d+(\.\d{1,2})?$/)]],
    custom: [false],
    endDate: [''],
    notes: ['', Validators.maxLength(500)]
  });
  readonly receiptForm = this.fb.nonNullable.group({
    amount: [null as number | null, [Validators.required, Validators.min(0.01), Validators.pattern(/^\d+(\.\d{1,2})?$/)]],
    paidOn: [this.today, Validators.required],
    method: ['BANK', Validators.required],
    reference: ['', [Validators.required, Validators.maxLength(120), Validators.pattern(/.*\S.*/)]],
    confirmed: [false, Validators.requiredTrue]
  });
  constructor() {
    this.createForm.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.createKey = crypto.randomUUID();
    });
    this.receiptForm.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.receiptKey = crypto.randomUUID();
    });
  }
  ngOnInit() {
    this.load();
    this.loadSubscriptions();
    this.loadReceipts();
  }
  ngOnDestroy() {
    this.dialog?.dismiss();
  }
  load() {
    this.overviewRequest?.unsubscribe();
    this.loading = true;
    this.error = '';
    this.overviewRequest = forkJoin({ overview: this.api.overview(this.year), catalog: this.pricing.catalog() })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.loading = false))
      )
      .subscribe({
        next: ({ overview, catalog }) => {
          this.overview = overview;
          this.catalog = catalog;
        },
        error: (e) => {
          this.overview = null;
          this.error = this.message(e);
        }
      });
  }
  loadSubscriptions(reset = false) {
    this.listRequest?.unsubscribe();
    if (reset) this.page = 1;
    this.listLoading = true;
    this.listError = '';
    this.listRequest = this.api
      .subscriptions(this.search, this.status, this.plan, this.page - 1)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.listLoading = false))
      )
      .subscribe({
        next: (p) => {
          this.subscriptions = p.content;
          this.total = p.totalElements;
        },
        error: (e) => {
          this.subscriptions = [];
          this.total = 0;
          this.listError = this.message(e);
        }
      });
  }
  loadReceipts() {
    this.receiptsRequest?.unsubscribe();
    this.receiptsLoading = true;
    this.receiptsError = '';
    this.receiptsRequest = this.api
      .receipts(this.receiptPage - 1)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.receiptsLoading = false))
      )
      .subscribe({
        next: (p) => {
          this.receipts = p.content;
          this.receiptTotal = p.totalElements;
        },
        error: (e) => {
          this.receipts = [];
          this.receiptTotal = 0;
          this.receiptsError = this.message(e);
        }
      });
  }
  get selectedPlan() {
    return this.catalog?.plans.find((p) => p.id === this.createForm.controls.planId.value);
  }
  get estimate() {
    const p = this.selectedPlan;
    return p && this.catalog
      ? price(p, this.catalog, this.createForm.controls.apartments.value, this.createForm.controls.cycle.value === 'ANNUAL')
      : null;
  }
  get invalidPlan() {
    const p = this.selectedPlan,
      v = this.createForm.getRawValue();
    if (!p) return true;
    if (v.custom)
      return (
        v.customPrice === null ||
        v.customPrice < 0 ||
        (!!v.endDate && v.endDate <= v.startDate) ||
        (p.id === 'INDIVIDUAL_FREE' && v.customPrice > 0)
      );
    return (
      p.quoteOnly ||
      (p.maxBuildings !== null && v.buildings > p.maxBuildings) ||
      (p.maxApartments !== null && v.apartments > p.maxApartments)
    );
  }
  enableCustomization() {
    if (this.createForm.controls.custom.value && this.createForm.controls.customPrice.value === null)
      this.createForm.controls.customPrice.setValue(this.estimate?.total ? this.estimate.total / 100 : 0);
  }
  openEdit(row: SubscriptionRow, template: TemplateRef<unknown>) {
    this.openCreate(template);
    this.editingId = row.id;
    this.createForm.patchValue({
      customerId: row.customerId,
      planId: row.planId,
      cycle: row.cycle,
      buildings: row.buildings,
      apartments: row.apartments,
      startDate: row.startDate,
      endDate: row.endDate,
      custom: true,
      customPrice: row.grossCents / 100,
      notes: row.notes || ''
    });
    this.createForm.controls.customerId.disable();
  }
  get chartMaximum() {
    return Math.max(1, ...(this.overview?.months.map((m) => m.collectedCents) ?? []));
  }
  distribution(id: string) {
    return this.overview?.plans.find((p) => p.planId === id);
  }
  monthDate(month: string) {
    return month + '-15T12:00:00';
  }
  openCreate(template: TemplateRef<unknown>) {
    this.formError = '';
    this.editingId = null;
    this.createForm.controls.customerId.enable();
    this.customers = [];
    this.createForm.reset({
      customerId: 0,
      planId: 'INDIVIDUAL_PLUS',
      cycle: 'MONTHLY',
      buildings: 1,
      apartments: 5,
      startDate: this.today,
      customPrice: null,
      custom: false,
      endDate: '',
      notes: ''
    });
    this.dialog = this.modal.open(template, { size: 'lg', centered: true, scrollable: true, backdrop: 'static' });
    this.dialog.result.catch(() => {});
    this.customersLoading = true;
    this.users
      .getAllUsers()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.customersLoading = false))
      )
      .subscribe({ next: (users) => (this.customers = users.filter((u) => !u.deleted)), error: (e) => (this.formError = this.message(e)) });
  }
  create() {
    this.createForm.markAllAsTouched();
    if (this.saving || this.createForm.invalid || this.invalidPlan) return;
    const v = this.createForm.getRawValue();
    this.save(
      this.api.customize(this.editingId, {
        customerId: Number(v.customerId),
        planId: v.planId,
        cycle: v.cycle,
        buildings: v.buildings,
        apartments: v.apartments,
        startDate: v.startDate,
        notes: v.notes,
        requestKey: this.createKey,
        custom: v.custom,
        ...(v.custom ? { grossCents: Math.round(v.customPrice! * 100), endDate: v.endDate || undefined } : {})
      }),
      'Subscription saved.'
    );
  }
  openReceipt(row: SubscriptionRow, template: TemplateRef<unknown>) {
    this.selected = row;
    this.formError = '';
    this.receiptForm.reset({ amount: row.balanceCents / 100, paidOn: this.today, method: 'BANK', reference: '', confirmed: false });
    this.receiptForm.controls.amount.setValidators([
      Validators.required,
      Validators.min(0.01),
      Validators.max(row.balanceCents / 100),
      Validators.pattern(/^\d+(\.\d{1,2})?$/)
    ]);
    this.receiptForm.controls.amount.updateValueAndValidity();
    this.dialog = this.modal.open(template, { centered: true, backdrop: 'static' });
    this.dialog.result.catch(() => {});
  }
  receive() {
    this.receiptForm.markAllAsTouched();
    if (this.saving || !this.selected || this.receiptForm.invalid) return;
    const v = this.receiptForm.getRawValue();
    if (v.paidOn > this.today) return;
    this.save(
      this.api.receive(this.selected.id, {
        amountCents: Math.round(v.amount! * 100),
        paidOn: v.paidOn,
        method: v.method,
        reference: v.reference.trim(),
        requestKey: this.receiptKey
      }),
      'Receipt recorded.'
    );
  }
  openCancel(row: SubscriptionRow, template: TemplateRef<unknown>) {
    this.selected = row;
    this.formError = '';
    this.dialog = this.modal.open(template, { centered: true, backdrop: 'static' });
    this.dialog.result.catch(() => {});
  }
  cancel() {
    if (this.selected && !this.saving) this.save(this.api.cancel(this.selected.id), 'Subscription cancelled.');
  }
  private save(request: import('rxjs').Observable<unknown>, success: string) {
    this.saving = true;
    this.formError = '';
    request
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.saving = false))
      )
      .subscribe({
        next: () => {
          this.dialog?.close();
          this.success = this.locale.text(success);
          this.load();
          this.loadSubscriptions();
          this.loadReceipts();
        },
        error: (e) => {
          this.formError = this.message(e);
          this.load();
          this.loadSubscriptions();
        }
      });
  }
  private message(e: unknown): string {
    const err = e as { error?: { message?: string; error?: string } };
    return this.locale.text(err?.error?.message || err?.error?.error || 'Could not load subscription finances. Please try again.');
  }
}
