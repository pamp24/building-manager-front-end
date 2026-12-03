import { Component, OnInit, OnDestroy, DestroyRef, TemplateRef, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgbModal, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';
import { SharedModule } from '../../shared.module';
import { AuthenticationService } from '../../service/authentication.service';
import { UiLocaleService } from '../../service/ui-locale.service';
import { SubscriptionBillingService, BillingMethod, BillingWallet, billingState } from '../../service/subscription-billing.service';
import { MemberSubscriptionService, SubscriptionPeriod } from '../../service/member-subscription.service';
import { planName } from '../../service/pricing.service';
@Component({
  selector: 'app-subscription-renewal-settings',
  imports: [SharedModule, RouterLink],
  templateUrl: './subscription-renewal-settings.component.html',
  styles: [
    `
      :host {
        display: block;
      }
      .card-type {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .card-img img {
        max-height: 25px;
        max-width: 45px;
      }
      .saved-card {
        border-radius: 12px;
      }
      .method-status {
        font-size: 12px;
      }
      .consent-box {
        display: flex;
        align-items: start;
        gap: 10px;
        margin: 16px 0;
        font-size: 12px;
      }
      .consent-box input {
        flex-shrink: 0;
        margin-top: 4px;
      }
      .provider-note {
        font-size: 12px;
        color: var(--bs-secondary-color);
      }
      .contract-list {
        border-top: 1px solid var(--bs-border-color);
        padding-top: 20px;
        margin-top: 24px;
      }
      .contract-row {
        display: flex;
        justify-content: space-between;
        align-items: start;
        gap: 16px;
        flex-wrap: wrap;
        padding: 15px 0;
        border-bottom: 1px solid var(--bs-border-color);
      }
      .amount-summary {
        border: 1px solid var(--bs-border-color);
        border-radius: 10px;
        padding: 14px;
        margin-block: 16px;
      }
      .amount-summary strong {
        font-size: 20px;
      }
      .empty-methods {
        text-align: center;
        padding: 30px;
        color: var(--bs-secondary-color);
      }
    `
  ]
})
export class SubscriptionRenewalSettingsComponent implements OnInit, OnDestroy {
  private readonly api = inject(SubscriptionBillingService);
  private readonly members = inject(MemberSubscriptionService);
  private readonly locale = inject(UiLocaleService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly modal = inject(NgbModal);
  private dialog?: NgbModalRef;
  readonly manager = ['BuildingManager', 'PropertyManager'].includes(inject(AuthenticationService).currentUserValue?.role || '');
  wallet: BillingWallet | null = null;
  periods: SubscriptionPeriod[] = [];
  loading = false;
  saving = false;
  error = '';
  success = '';
  activeTab = 3;
  provider: 'VIVA' | 'PAYPAL' = 'VIVA';
  periodId = 0;
  recurringConsent = false;
  saveForFuture = false;
  selected: BillingMethod | null = null;
  private requestKey = crypto.randomUUID();
  readonly planName = planName;
  readonly stateLabel = billingState;
  ngOnInit() {
    if (this.manager) this.load();
  }
  ngOnDestroy() {
    this.dialog?.dismiss();
  }
  load() {
    this.loading = true;
    this.error = '';
    forkJoin({ wallet: this.api.wallet(), summary: this.members.summary() })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.loading = false))
      )
      .subscribe({
        next: ({ wallet, summary }) => {
          this.wallet = wallet;
          this.periods = [summary.upcoming, summary.current].filter((p): p is SubscriptionPeriod => !!p && p.grossCents > 0);
          if (!this.periods.some((p) => p.id === this.periodId)) this.periodId = this.periods[0]?.id || 0;
        },
        error: (e) => (this.error = this.message(e))
      });
  }
  get currentPeriod() {
    return this.periods.find((p) => p.id === Number(this.periodId));
  }
  get cards() {
    return this.wallet?.methods.filter((m) => m.provider === 'VIVA' && (m.last4 || m.state !== 'CANCELLED')) || [];
  }
  get paypal() {
    return this.wallet?.methods.filter((m) => m.provider === 'PAYPAL' && (m.paypalEmail || m.state !== 'CANCELLED')) || [];
  }
  get openAgreement() {
    return this.wallet?.methods.some((m) => m.state !== 'CANCELLED') || false;
  }
  get providerAvailable() {
    return this.provider === 'VIVA' ? this.wallet?.vivaAvailable : this.wallet?.paypalAvailable;
  }
  changed() {
    this.requestKey = crypto.randomUUID();
  }
  begin(provider: 'VIVA' | 'PAYPAL') {
    this.provider = provider;
    this.activeTab = 3;
    this.recurringConsent = false;
    this.saveForFuture = false;
    this.changed();
  }
  checkout() {
    if (this.saving || !this.currentPeriod || !this.recurringConsent || this.openAgreement) return;
    if (!this.providerAvailable) {
      this.success = '';
      this.error = this.locale.text('This payment method is temporarily unavailable. Please try again later.');
      return;
    }
    this.saving = true;
    this.error = '';
    this.api
      .checkout({
        periodId: this.currentPeriod.id,
        provider: this.provider,
        recurringConsent: this.recurringConsent,
        saveForFuture: this.saveForFuture,
        requestKey: this.requestKey
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.saving = false))
      )
      .subscribe({
        next: (r) => {
          const url = new URL(r.approvalUrl);
          const allowed = ['www.vivapayments.com', 'demo.vivapayments.com', 'www.paypal.com', 'www.sandbox.paypal.com'];
          if (url.protocol !== 'https:' || !allowed.includes(url.hostname)) {
            this.error = this.locale.text('The secure payment link could not be verified.');
            return;
          }
          window.location.assign(url.href);
        },
        error: (e) => {
          this.error = this.message(e);
          this.loadWalletOnly();
        }
      });
  }
  review(method: BillingMethod, template: TemplateRef<unknown>) {
    this.selected = method;
    this.dialog = this.modal.open(template, { centered: true, backdrop: 'static' });
    this.dialog.result.catch(() => {});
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
          this.success = this.locale.text('Your renewal cancellation request was recorded. Check the provider status below.');
          this.load();
        },
        error: (e) => {
          this.error = this.message(e);
          this.dialog?.close();
          this.loadWalletOnly();
        }
      });
  }
  remove(method: BillingMethod) {
    if (this.saving || method.state !== 'CANCELLED') return;
    this.saving = true;
    this.api
      .remove(method.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.saving = false))
      )
      .subscribe({ next: () => this.load(), error: (e) => (this.error = this.message(e)) });
  }
  private loadWalletOnly() {
    this.api
      .wallet()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (w) => (this.wallet = w), error: () => {} });
  }
  private message(e: unknown) {
    const err = e as { error?: { message?: string; error?: string } };
    return this.locale.text(err.error?.message || err.error?.error || 'Could not load payment settings. Please try again.');
  }
}
