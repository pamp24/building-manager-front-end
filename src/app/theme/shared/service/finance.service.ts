import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { BuildingFinanceDTO } from '../models/buildingFinanceDTO';
import {
  FinanceBuildingOption,
  TreasurySnapshot,
  UnrecordedCash,
  TreasurySetup,
  TreasurySettings,
  TreasuryEntryRequest,
  TreasuryFilters,
  TreasuryDebt,
  TreasuryReceipt
} from '../models/treasury.model';

@Injectable({ providedIn: 'root' })
export class FinanceService {
  private baseUrl = environment.apiUrl + '/api/v1/finance';
  constructor(private http: HttpClient) {}

  getMyBuildingFinance(): Observable<BuildingFinanceDTO> {
    return this.http.get<BuildingFinanceDTO>(this.baseUrl + '/my-building');
  }

  getBuildingFinance(buildingId: number): Observable<BuildingFinanceDTO> {
    return this.http.get<BuildingFinanceDTO>(this.baseUrl + '/building/' + buildingId);
  }

  getBuildings(): Observable<FinanceBuildingOption[]> {
    return this.http.get<FinanceBuildingOption[]>(this.baseUrl + '/buildings');
  }

  getTreasury(buildingId: number, filters: TreasuryFilters): Observable<TreasurySnapshot> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== '' && value !== undefined && value !== null) params = params.set(key, String(value));
    }
    return this.http.get<TreasurySnapshot>(this.treasuryUrl(buildingId), { params });
  }

  setupTreasury(buildingId: number, request: TreasurySetup): Observable<void> {
    return this.http.post<void>(this.treasuryUrl(buildingId) + '/setup', request);
  }

  updateTreasurySettings(buildingId: number, request: TreasurySettings & { version: number }): Observable<void> {
    return this.http.put<void>(this.treasuryUrl(buildingId) + '/settings', request);
  }

  addTreasuryEntry(buildingId: number, request: TreasuryEntryRequest): Observable<void> {
    return this.http.post<void>(this.treasuryUrl(buildingId) + '/transactions', request);
  }

  reverseTreasuryEntry(buildingId: number, entryId: number, reason: string): Observable<void> {
    return this.http.post<void>(this.treasuryUrl(buildingId) + '/transactions/' + entryId + '/reverse', { reason });
  }

  getDebts(buildingId: number): Observable<TreasuryDebt[]> {
    return this.http.get<TreasuryDebt[]>(this.treasuryUrl(buildingId) + '/grouped-debts');
  }

  recordReceipt(buildingId: number, request: TreasuryReceipt): Observable<void> {
    return this.http.post<void>(this.treasuryUrl(buildingId) + '/grouped-receipts', request);
  }

  getUnrecordedCash(buildingId: number): Observable<UnrecordedCash[]> {
    return this.http.get<UnrecordedCash[]>(this.treasuryUrl(buildingId) + '/unrecorded-cash');
  }

  importCashPayment(buildingId: number, paymentId: number): Observable<void> {
    return this.http.post<void>(this.treasuryUrl(buildingId) + '/payments/' + paymentId + '/import', {});
  }

  private treasuryUrl(buildingId: number): string {
    return this.baseUrl + '/building/' + buildingId + '/treasury';
  }
}
