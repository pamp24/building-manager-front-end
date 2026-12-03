import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from 'src/environments/environment';
import { FinancePage } from './admin-finance.service';
export interface SubscriptionPeriod {
  id: number;
  planId: string;
  cycle: string;
  buildings: number;
  apartments: number;
  startDate: string;
  endDate: string;
  grossCents: number;
  paidCents: number;
  balanceCents: number;
  status: string;
  currency: string;
  cancellable: boolean;
}
export interface MemberSubscriptionSummary {
  asOf: string;
  audience: 'individual' | 'business';
  onlineAvailable: boolean;
  automaticRenewal?: boolean;
  current: SubscriptionPeriod | null;
  upcoming: SubscriptionPeriod | null;
}
export interface MemberSubscriptionReceipt {
  id: number;
  subscriptionId: number;
  planId: string;
  amountCents: number;
  paidOn: string;
  method: string;
  reference: string;
}
export interface SubscriptionOrder {
  planId: string;
  cycle: string;
  buildings: number;
  apartments: number;
  requestKey: string;
}
@Injectable({ providedIn: 'root' })
export class MemberSubscriptionService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/api/v1/subscriptions/me`;
  summary() {
    return this.http.get<MemberSubscriptionSummary>(this.base);
  }
  periods(page: number) {
    return this.http.get<FinancePage<SubscriptionPeriod>>(`${this.base}/periods`, { params: { page, size: 15 } });
  }
  receipts(page: number) {
    return this.http.get<FinancePage<MemberSubscriptionReceipt>>(`${this.base}/receipts`, { params: { page, size: 15 } });
  }
  order(request: SubscriptionOrder) {
    return this.http.post<SubscriptionPeriod>(`${this.base}/orders`, request);
  }
  cancel(id: number) {
    return this.http.post<SubscriptionPeriod>(`${this.base}/orders/${id}/cancel`, {});
  }
}
