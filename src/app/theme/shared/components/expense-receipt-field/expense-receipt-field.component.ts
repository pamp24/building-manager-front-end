import { IconService } from '@ant-design/icons-angular';
import { PaperClipOutline, FileDoneOutline, CloseOutline } from '@ant-design/icons-angular/icons';
import { Component, Input, Output, EventEmitter, DestroyRef, inject } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { SharedModule } from '../../shared.module';
import { ExpenseReceiptService } from '../../service/expense-receipt.service';
import { UiLocaleService } from '../../service/ui-locale.service';
@Component({
  selector: 'app-expense-receipt-field',
  imports: [SharedModule],
  templateUrl: './expense-receipt-field.component.html',
  styleUrl: './expense-receipt-field.component.scss'
})
export class ExpenseReceiptFieldComponent {
  @Input({ required: true }) item!: AbstractControl;
  @Input() buildingId?: number;
  @Input() disabled = false;
  @Output() busyChange = new EventEmitter<boolean>();
  private readonly api = inject(ExpenseReceiptService);
  private readonly locale = inject(UiLocaleService);
  private readonly destroyRef = inject(DestroyRef);
  uploading = false;
  downloading = false;
  error = '';
  constructor() {
    inject(IconService).addIcon(PaperClipOutline, FileDoneOutline, CloseOutline);
  }
  upload(event: Event): void {
    const input = event.target as HTMLInputElement,
      file = input.files?.[0];
    input.value = '';
    if (!file || !this.buildingId || this.uploading || this.disabled) return;
    this.error = '';
    if (file.size > 10 * 1024 * 1024 || !/\.(pdf|jpe?g|png)$/i.test(file.name)) {
      this.error = this.locale.text('Choose a PDF, JPG or PNG receipt up to 10 MB.');
      return;
    }
    this.uploading = true;
    this.busyChange.emit(true);
    this.api
      .upload(this.buildingId, file)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.uploading = false;
          this.busyChange.emit(false);
        })
      )
      .subscribe({
        next: (receipt) => this.item.patchValue({ receiptId: receipt.id, receiptName: receipt.name }),
        error: (error) =>
          (this.error = this.locale.text(error.error?.message || error.error?.error || 'Could not upload the receipt. Please try again.'))
      });
  }
  download(): void {
    const id = this.item.get('receiptId')?.value;
    if (!id || this.downloading) return;
    this.downloading = true;
    this.error = '';
    this.api
      .download(id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.downloading = false))
      )
      .subscribe({
        next: (blob) => this.api.save(blob, this.item.get('receiptName')?.value || 'receipt'),
        error: () => (this.error = this.locale.text('Could not download the receipt. Please try again.'))
      });
  }
  remove(): void {
    if (!this.uploading && !this.disabled) this.item.patchValue({ receiptId: null, receiptName: '' });
  }
}
