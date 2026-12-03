import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from 'src/environments/environment';
export interface ExpenseReceipt {
  id: string;
  name: string;
  contentType: string;
  size: number;
}
@Injectable({ providedIn: 'root' })
export class ExpenseReceiptService {
  private readonly http = inject(HttpClient);
  private readonly url = environment.apiUrl + '/api/v1/expenses/receipts';
  upload(buildingId: number, file: File) {
    const data = new FormData();
    data.append('file', file);
    return this.http.post<ExpenseReceipt>(this.url + '/building/' + buildingId, data);
  }
  download(id: string) {
    return this.http.get(this.url + '/' + encodeURIComponent(id), { responseType: 'blob' });
  }
  save(blob: Blob, name: string): void {
    const url = URL.createObjectURL(blob),
      link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
