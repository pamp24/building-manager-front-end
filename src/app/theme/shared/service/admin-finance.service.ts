import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from 'src/environments/environment';

export interface FinancePage<T> {
  content: T[];
  totalElements: number;
  number: number;
  size: number;
}
export interface SubscriptionRow {
  id: number;
  customerId: number;
  customer: string;
  email: string;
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
  notes: string | null;
}
export interface SubscriptionReceiptRow {
  id: number;
  subscriptionId: number;
  customer: string;
  email: string;
  planId: string;
  amountCents: number;
  paidOn: string;
  method: string;
  reference: string;
  recordedAt: string;
}
export interface SubscriptionOverview {
  asOf: string;
  year: number;
  currency: string;
  totalSubscriptions: number;
  activeSubscriptions: number;
  paidSubscriptions: number;
  freeSubscriptions: number;
  pendingSubscriptions: number;
  scheduledSubscriptions: number;
  expiredSubscriptions: number;
  cancelledSubscriptions: number;
  expiringSoon: number;
  monthlyEquivalentCents: number;
  collectedThisMonthCents: number;
  collectedYearCents: number;
  months: { month: string; collectedCents: number; newSubscriptions: number }[];
  plans: { planId: string; active: number; paying: number; monthlyEquivalentCents: number }[];
}
export interface SubscriptionAnalytics {
  asOf: string;
  year: number;
  recordedCustomers: number;
  activeCustomers: number;
  activeFreeCustomers: number;
  activePaidCustomers: number;
  paidShare: number;
  startedFreeCustomers: number;
  upgradedCustomers: number;
  freeConversion: number;
  stillFreeCustomers: number;
  inactiveFreeCustomers: number;
  directPaidCustomers: number;
  monthlyCustomers: number;
  annualCustomers: number;
  averageMonthlyValueCents: number;
  plans: { planId: string; activeCustomers: number; share: number; pendingPeriods: number; upgradedCustomers: number }[];
  months: { month: string; firstPaidCustomers: number; freeUpgrades: number }[];
}
export interface CreateSubscription {
  customerId: number;
  planId: string;
  cycle: string;
  buildings: number;
  apartments: number;
  startDate: string;
  customGrossCents?: number;
  notes: string;
  requestKey: string;
}
export interface RecordSubscriptionReceipt {
  amountCents: number;
  paidOn: string;
  method: string;
  reference: string;
  requestKey: string;
}
@Injectable({ providedIn: 'root' })
export class AdminFinanceService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/api/v1/admin/finance`;
  analytics(year: number) {
    return this.http.get<SubscriptionAnalytics>(`${this.base}/analytics`, { params: { year } });
  }
  overview(year?: number) {
    return this.http.get<SubscriptionOverview>(`${this.base}/overview`, { params: year ? { year } : {} });
  }
  subscriptions(search: string, status: string, plan: string, page: number) {
    let params = new HttpParams().set('page', page).set('size', 15);
    if (search.trim()) params = params.set('search', search.trim());
    if (status) params = params.set('status', status);
    if (plan) params = params.set('plan', plan);
    return this.http.get<FinancePage<SubscriptionRow>>(`${this.base}/subscriptions`, { params });
  }
  receipts(page: number) {
    return this.http.get<FinancePage<SubscriptionReceiptRow>>(`${this.base}/receipts`, { params: { page, size: 15 } });
  }
  customize(
    id: number | null,
    request: {
      customerId: number;
      planId: string;
      cycle: string;
      buildings: number;
      apartments: number;
      startDate: string;
      endDate?: string;
      custom: boolean;
      grossCents?: number;
      notes: string;
      requestKey: string;
    }
  ) {
    return id === null
      ? this.http.post(`${this.base}/subscriptions/customize`, request)
      : this.http.put(`${this.base}/subscriptions/${id}/customize`, request);
  }
  create(request: CreateSubscription) {
    return this.http.post<SubscriptionRow>(`${this.base}/subscriptions`, request);
  }
  receive(id: number, request: RecordSubscriptionReceipt) {
    return this.http.post<SubscriptionReceiptRow>(`${this.base}/subscriptions/${id}/receipts`, request);
  }
  cancel(id: number) {
    return this.http.post<SubscriptionRow>(`${this.base}/subscriptions/${id}/cancel`, {});
  }
}
export function subscriptionStatus(status: string): string {
  const labels: Record<string, string> = {
    ACTIVE: 'Active',
    PENDING: 'Awaiting payment',
    SCHEDULED: 'Scheduled',
    EXPIRED: 'Expired',
    CANCELLED: 'Cancelled'
  };
  return labels[status] ?? status;
}
