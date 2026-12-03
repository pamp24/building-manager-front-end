import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from 'src/environments/environment';
export interface BillingMethod {
  id: string;
  provider: 'VIVA' | 'PAYPAL';
  state: string;
  saveForFuture: boolean;
  last4: string | null;
  brand: string | null;
  expiryMonth: number | null;
  expiryYear: number | null;
  paypalEmail: string | null;
  nextChargeOn: string | null;
  cancelledAt: string | null;
  consentAt: string;
  planId: string;
  cycle: string;
  amountCents: number;
  periodId: number;
}
export interface BillingWallet {
  vivaAvailable: boolean;
  paypalAvailable: boolean;
  methods: BillingMethod[];
}
export interface BillingCheckout {
  periodId: number;
  provider: 'VIVA' | 'PAYPAL';
  recurringConsent: boolean;
  saveForFuture: boolean;
  requestKey: string;
}
export function billingState(state: string): string {
  const labels: Record<string, string> = {
    CREATING: 'Preparing secure checkout',
    SETUP_PENDING: 'Payment setup awaiting verification',
    AWAITING_APPROVAL: 'Awaiting provider approval',
    ACTIVE: 'Automatic renewal active',
    PAYMENT_PENDING: 'Payment awaiting verification',
    PAST_DUE: 'Payment failed',
    REQUIRES_REVIEW: 'Payment needs verification',
    METHOD_REQUIRED: 'Update your payment method',
    CANCELLING: 'Cancellation awaiting provider confirmation',
    CANCELLED: 'Automatic renewal cancelled'
  };
  return labels[state] || state;
}
@Injectable({ providedIn: 'root' })
export class SubscriptionBillingService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/api/v1/billing/me`;
  wallet() {
    return this.http.get<BillingWallet>(this.base);
  }
  checkout(data: BillingCheckout) {
    return this.http.post<{ id: string; approvalUrl: string; state: string }>(`${this.base}/checkout`, data);
  }
  cancel(id: string) {
    return this.http.post<BillingMethod>(`${this.base}/agreements/${id}/cancel`, {});
  }
  remove(id: string) {
    return this.http.delete<BillingMethod>(`${this.base}/methods/${id}`);
  }
}
