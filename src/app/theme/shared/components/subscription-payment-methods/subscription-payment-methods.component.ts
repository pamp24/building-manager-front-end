import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SharedModule } from '../../shared.module';
import { UiLocaleService } from '../../service/ui-locale.service';
import { SavedPaymentMethodsService, SavedMethodsWallet, SavedPaymentMethod } from '../../service/saved-payment-methods.service';
@Component({
  selector: 'app-subscription-payment-methods',
  imports: [SharedModule],
  templateUrl: './subscription-payment-methods.component.html',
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
      .consent-box {
        display: flex;
        align-items: start;
        gap: 10px;
        margin: 20px 0;
        font-size: 12px;
      }
      .consent-box input {
        flex-shrink: 0;
        margin-top: 3px;
      }
      .empty-methods {
        text-align: center;
        padding: 30px;
        color: var(--bs-secondary-color);
      }
      .card-fields {
        max-width: 680px;
      }
      .card-fields label {
        font-size: 12px;
      }
      .card-fields .form-control {
        margin-top: 8px;
      }
      .card-brands {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .card-brands img {
        height: 22px;
        width: auto;
      }
      .card-help {
        font-size: 12px;
        color: var(--bs-secondary-color);
        margin: 14px 0 20px;
      }
      .method-status {
        font-size: 11px;
        color: var(--bs-secondary-color);
        margin-top: 8px;
      }
      .add-method-heading {
        margin: 5px 0 18px;
      }
    `
  ]
})
export class SubscriptionPaymentMethodsComponent implements OnInit {
  private readonly api = inject(SavedPaymentMethodsService);
  private readonly locale = inject(UiLocaleService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  wallet: SavedMethodsWallet | null = null;
  loading = false;
  saving = false;
  error = '';
  success = '';
  activeTab = 1;
  adding = false;
  type: 'CARD' | 'PAYPAL' = 'CARD';
  holderName = '';
  label = '';
  saveConsent = false;
  private requestKey = crypto.randomUUID();
  ngOnInit() {
    this.load();
    const id = this.route.snapshot.queryParamMap.get('walletReturn');
    if (id && /^[0-9a-f-]{36}$/i.test(id)) this.confirmPaypal(id);
  }
  load() {
    this.loading = true;
    this.api
      .wallet()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.loading = false))
      )
      .subscribe({ next: (w) => (this.wallet = w), error: (e) => (this.error = this.message(e)) });
  }
  get cards() {
    return this.wallet?.methods.filter((m) => m.type === 'CARD') || [];
  }
  get paypal() {
    return this.wallet?.methods.filter((m) => m.type === 'PAYPAL') || [];
  }
  get ready() {
    return this.type === 'CARD' ? this.wallet?.cardAvailable : this.wallet?.paypalAvailable;
  }
  changed() {
    this.requestKey = crypto.randomUUID();
    this.error = '';
  }
  selectType(type: 'CARD' | 'PAYPAL') {
    if (this.saving) return;
    this.type = type;
    this.activeTab = type === 'CARD' ? 1 : 2;
    this.adding = false;
    this.saveConsent = false;
    this.holderName = '';
    this.label = '';
    this.changed();
  }
  add(type: 'CARD' | 'PAYPAL') {
    this.type = type;
    this.activeTab = type === 'CARD' ? 1 : 2;
    this.adding = true;
    this.saveConsent = false;
    this.holderName = '';
    this.label = '';
    this.changed();
  }
  setup() {
    if (this.saving || this.loading || !this.saveConsent || (this.type === 'CARD' && !this.holderName.trim())) return;
    if (!this.ready) {
      this.error = this.locale.text('This payment method is temporarily unavailable. Please try again later.');
      return;
    }
    this.error = '';
    this.saving = true;
    this.api
      .setup({
        provider: this.type === 'CARD' ? 'VIVA' : 'PAYPAL',
        holderName: this.holderName.trim(),
        label: this.label.trim(),
        saveConsent: this.saveConsent,
        requestKey: this.requestKey
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.saving = false))
      )
      .subscribe({
        next: (r) => {
          let url: URL;
          try {
            url = new URL(r.approvalUrl);
          } catch {
            this.error = this.locale.text('The secure payment link could not be verified.');
            return;
          }
          if (
            url.protocol !== 'https:' ||
            !['www.vivapayments.com', 'demo.vivapayments.com', 'www.paypal.com', 'www.sandbox.paypal.com'].includes(url.hostname)
          ) {
            this.error = this.locale.text('The secure payment link could not be verified.');
            return;
          }
          window.location.assign(url.href);
        },
        error: (e) => {
          this.error = this.message(e);
          this.load();
        }
      });
  }
  remove(method: SavedPaymentMethod) {
    if (this.saving) return;
    this.saving = true;
    this.api
      .remove(method.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.saving = false))
      )
      .subscribe({
        next: () => {
          this.success = this.locale.text('The saved payment method was removed.');
          this.load();
        },
        error: (e) => (this.error = this.message(e))
      });
  }
  status(method: SavedPaymentMethod) {
    return this.locale.text(
      method.state === 'READY'
        ? 'Verified payment method'
        : method.state === 'REQUIRES_REVIEW'
          ? 'Payment method needs verification'
          : 'Awaiting provider approval'
    );
  }
  private confirmPaypal(id: string) {
    this.saving = true;
    this.api
      .confirmPaypal(id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.saving = false))
      )
      .subscribe({
        next: () => {
          this.success = '';
          void this.router.navigate([], {
            relativeTo: this.route,
            queryParams: { walletReturn: null },
            queryParamsHandling: 'merge',
            replaceUrl: true
          });
          this.load();
        },
        error: (e) => (this.error = this.message(e))
      });
  }
  private message(e: unknown) {
    const err = e as { error?: { message?: string; error?: string } };
    return this.locale.text(err.error?.message || err.error?.error || 'Could not load payment settings. Please try again.');
  }
}
