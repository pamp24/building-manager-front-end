import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

export interface CreateIntentRequest {
  statementId: number;
  userId: number;
  apartmentId: number;
  amount: number;
  gateway: string;
  returnUrl?: string;
  cancelUrl?: string;
}

export interface CreateIntentResponse {
  clientSecret?: string;
  gatewayTransactionId?: string;
  checkoutUrl?: string;
  gateway: string;
}

export interface PaymentPreview {
  statementId: number;
  apartmentId: number;
  code: string;
  month: string;
  buildingName: string;
  apartment: string;
  issueDate: string | null;
  dueDate: string | null;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  payable: boolean;
  onlineAvailable: boolean;
  managerName: string | null;
  managerPhone: string | null;
  managerEmail: string | null;
  charges: { id: number; category: string; description: string; amount: number; paid: number; remaining: number }[];
}

@Injectable({ providedIn: 'root' })
export class PaymentGatewayService {
  private baseUrl = `${environment.apiUrl}/api/v1/payments`;

  constructor(private http: HttpClient) {}

  getPreview(statementId: number, apartmentId?: number): Observable<PaymentPreview> {
    let params = new HttpParams().set('statementId', String(statementId));
    if (apartmentId) params = params.set('apartmentId', String(apartmentId));
    return this.http.get<PaymentPreview>(`${this.baseUrl}/preview`, { params });
  }

  createIntent(req: CreateIntentRequest): Observable<CreateIntentResponse> {
    return this.http.post<CreateIntentResponse>(`${this.baseUrl}/create-intent`, req);
  }
}
