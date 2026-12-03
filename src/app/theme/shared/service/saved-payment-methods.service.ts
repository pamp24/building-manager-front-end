import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from 'src/environments/environment';
export interface SavedPaymentMethod {
  id: string;
  type: 'CARD' | 'PAYPAL';
  state: string;
  label: string | null;
  holderName: string | null;
  last4: string | null;
  brand: string | null;
  expiryMonth: number | null;
  expiryYear: number | null;
  paypalEmail: string | null;
  verifiedAt: string | null;
}
export interface SavedMethodsWallet {
  cardAvailable: boolean;
  paypalAvailable: boolean;
  inlineCardEntryAvailable: boolean;
  methods: SavedPaymentMethod[];
}
@Injectable({ providedIn: 'root' })
export class SavedPaymentMethodsService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/api/v1/payment-methods/me`;
  wallet() {
    return this.http.get<SavedMethodsWallet>(this.base);
  }
  setup(request: { provider: 'VIVA' | 'PAYPAL'; label: string; holderName: string; saveConsent: boolean; requestKey: string }) {
    return this.http.post<{ id: string; approvalUrl: string; state: string }>(`${this.base}/setup`, request);
  }
  confirmPaypal(id: string) {
    return this.http.post<SavedPaymentMethod>(`${this.base}/${id}/confirm-paypal`, {});
  }
  remove(id: string) {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
