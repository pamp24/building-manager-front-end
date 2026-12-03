import { SubscriptionRenewalSettingsComponent } from 'src/app/theme/shared/components/subscription-renewal-settings/subscription-renewal-settings.component';
import { Component, DestroyRef, OnDestroy, OnInit, TemplateRef, inject } from '@angular/core';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { FormBuilder, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, forkJoin, Subscription } from 'rxjs';
import { NgbModal, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';
import { SharedModule } from 'src/app/theme/shared/shared.module';
import {
  MemberSubscriptionService,
  MemberSubscriptionSummary,
  SubscriptionPeriod,
  MemberSubscriptionReceipt
} from 'src/app/theme/shared/service/member-subscription.service';
import { PricingService, PricingCatalog, planName, price, eligible } from 'src/app/theme/shared/service/pricing.service';
import { subscriptionStatus } from 'src/app/theme/shared/service/admin-finance.service';
import { UiLocaleService } from 'src/app/theme/shared/service/ui-locale.service';
@Component({
  selector: 'app-my-subscription',
  imports: [SharedModule, RouterLink, SubscriptionRenewalSettingsComponent],
  templateUrl: './my-subscription.component.html',
  styleUrl: './my-subscription.component.scss'
})
export class MySubscriptionComponent implements OnInit, OnDestroy {
  private readonly api = inject(MemberSubscriptionService);
  private readonly pricing = inject(PricingService);
  private readonly modal = inject(NgbModal);
  private readonly locale = inject(UiLocaleService);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private dialog?: NgbModalRef;
  private summaryRequest?: Subscription;
  private periodsRequest?: Subscription;
  private receiptsRequest?: Subscription;
  private requestKey = crypto.randomUUID();
  private initialized = false;
  summary: MemberSubscriptionSummary | null = null;
  catalog: PricingCatalog | null = null;
  periods: SubscriptionPeriod[] = [];
  receipts: MemberSubscriptionReceipt[] = [];
  loading = true;
  periodsLoading = false;
  receiptsLoading = false;
  saving = false;
  error = '';
  periodsError = '';
  receiptsError = '';
  formError = '';
  success = '';
  selectionNotice = '';
  periodPage = 1;
  receiptPage = 1;
  periodTotal = 0;
  receiptTotal = 0;
  selected: SubscriptionPeriod | null = null;
  readonly planName = planName;
  readonly statusLabel = subscriptionStatus;
  readonly form = this.fb.nonNullable.group({
    planId: ['', Validators.required],
    cycle: ['MONTHLY', Validators.required],
    buildings: [1, [Validators.required, Validators.min(1), Validators.max(100000), Validators.pattern(/^\d+$/)]],
    apartments: [5, [Validators.required, Validators.min(1), Validators.max(100000), Validators.pattern(/^\d+$/)]]
  });
  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => (this.requestKey = crypto.randomUUID()));
  }
  ngOnInit() {
    this.load();
    this.loadPeriods();
    this.loadReceipts();
  }
  ngOnDestroy() {
    this.dialog?.dismiss();
  }
  load() {
    this.summaryRequest?.unsubscribe();
    this.loading = true;
    this.error = '';
    this.summaryRequest = forkJoin({ summary: this.api.summary(), catalog: this.pricing.catalog() })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.loading = false))
      )
      .subscribe({
        next: ({ summary, catalog }) => {
          this.summary = summary;
          this.catalog = catalog;
          if (!this.initialized) {
            const q = this.route.snapshot.queryParamMap,
              defaultPlan = summary.current?.planId || this.plans.find((p) => !p.quoteOnly)?.id || '';
            const requested = q.get('plan');
            if (requested && !this.plans.some((p) => p.id === requested))
              this.selectionNotice = this.locale.text('Choose a plan for your account type.');
            this.form.patchValue({
              planId: this.plans.some((p) => p.id === requested) ? requested! : defaultPlan,
              cycle: q.get('cycle') === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY',
              buildings: this.count(q.get('buildings'), summary.current?.buildings || 1),
              apartments: this.count(q.get('apartments'), summary.current?.apartments || 5)
            });
            if (!this.plans.some((p) => p.id === this.form.controls.planId.value))
              this.form.controls.planId.setValue(this.plans[0]?.id || '');
            this.initialized = true;
          }
        },
        error: (e) => {
          this.summary = null;
          this.error = this.message(e);
        }
      });
  }
  loadPeriods() {
    this.periodsRequest?.unsubscribe();
    this.periodsLoading = true;
    this.periodsError = '';
    this.periodsRequest = this.api
      .periods(this.periodPage - 1)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.periodsLoading = false))
      )
      .subscribe({
        next: (p) => {
          this.periods = p.content;
          this.periodTotal = p.totalElements;
        },
        error: (e) => {
          this.periods = [];
          this.periodsError = this.message(e);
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
          this.receiptsError = this.message(e);
        }
      });
  }
  get plans() {
    return this.catalog?.plans.filter((p) => p.id.startsWith(this.summary?.audience === 'business' ? 'BUSINESS_' : 'INDIVIDUAL_')) || [];
  }
  get selectedPlan() {
    return this.plans.find((p) => p.id === this.form.controls.planId.value);
  }
  get estimate() {
    const p = this.selectedPlan;
    return p && this.catalog
      ? price(p, this.catalog, this.form.controls.apartments.value, this.form.controls.cycle.value === 'ANNUAL')
      : null;
  }
  get blocked() {
    return (
      !!this.summary?.automaticRenewal || !!this.summary?.upcoming || !!(this.summary?.current && this.summary.current.balanceCents > 0)
    );
  }
  get canOrder() {
    const p = this.selectedPlan,
      v = this.form.getRawValue();
    return (
      !!this.summary &&
      !this.loading &&
      !this.blocked &&
      this.form.valid &&
      !!p &&
      !p.quoteOnly &&
      eligible(p, v.buildings, v.apartments) &&
      !!this.estimate
    );
  }
  get startDate() {
    return this.summary?.current?.endDate || this.summary?.asOf;
  }
  choose(id: string) {
    this.form.controls.planId.setValue(id);
  }
  confirm(template: TemplateRef<unknown>) {
    if (!this.canOrder || this.saving) return;
    this.formError = '';
    this.open(template);
  }
  order() {
    if (!this.canOrder || this.saving) return;
    const v = this.form.getRawValue();
    this.saving = true;
    this.formError = '';
    this.api
      .order({ ...v, requestKey: this.requestKey })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.saving = false))
      )
      .subscribe({
        next: (period) => {
          this.dialog?.close();
          this.success = this.locale.text(
            period.grossCents === 0
              ? 'Your free subscription is confirmed.'
              : 'Your plan selection was recorded. Activation requires full payment confirmation.'
          );
          this.requestKey = crypto.randomUUID();
          this.refresh();
        },
        error: (e) => {
          this.formError = this.message(e);
          this.load();
        }
      });
  }
  confirmCancel(period: SubscriptionPeriod, template: TemplateRef<unknown>) {
    this.selected = period;
    this.formError = '';
    this.open(template);
  }
  cancel() {
    if (!this.selected || this.saving) return;
    this.saving = true;
    this.api
      .cancel(this.selected.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.saving = false))
      )
      .subscribe({
        next: () => {
          this.dialog?.close();
          this.success = this.locale.text('Subscription request cancelled.');
          this.refresh();
        },
        error: (e) => {
          this.formError = this.message(e);
          this.refresh();
        }
      });
  }
  private refresh() {
    this.load();
    this.loadPeriods();
    this.loadReceipts();
  }
  private open(template: TemplateRef<unknown>) {
    this.dialog = this.modal.open(template, { centered: true, backdrop: 'static' });
    this.dialog.result.catch(() => {});
  }
  private count(input: string | null, fallback: number) {
    const n = Number(input);
    return Number.isInteger(n) && n >= 1 && n <= 100000 ? n : fallback;
  }
  private message(e: unknown) {
    const err = e as { error?: { message?: string; error?: string } };
    return this.locale.text(err?.error?.message || err?.error?.error || 'Could not load your subscription. Please try again.');
  }
}
