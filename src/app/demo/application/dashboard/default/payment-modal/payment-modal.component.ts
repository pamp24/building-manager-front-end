import { Component, DestroyRef, Input, OnInit, inject } from '@angular/core';
import { FormControl, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, finalize } from 'rxjs';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { IconService } from '@ant-design/icons-angular';
import { WalletOutline, CreditCardOutline, CheckCircleOutline, InfoCircleOutline, ArrowLeftOutline } from '@ant-design/icons-angular/icons';
import { SharedModule } from 'src/app/theme/shared/shared.module';
import { UiLocaleService } from 'src/app/theme/shared/service/ui-locale.service';
import { PaymentGatewayService, PaymentPreview } from 'src/app/theme/shared/service/payment-gateway.service';
import { expenseCategoryLabel } from 'src/app/theme/shared/models/expense-categories';

export interface PaymentTask {
  statementId: number;
  apartmentId?: number;
  code?: string;
}
@Component({
  selector: 'app-payment-modal',
  imports: [SharedModule],
  templateUrl: './payment-modal.component.html',
  styleUrl: './payment-modal.component.scss'
})
export class PaymentModalComponent implements OnInit {
  @Input() allocation!: PaymentTask;
  readonly activeModal = inject(NgbActiveModal);
  private readonly api = inject(PaymentGatewayService);
  private readonly locale = inject(UiLocaleService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  preview: PaymentPreview | null = null;
  loading = true;
  checking = false;
  error = '';
  fullAmount = true;
  step: 'form' | 'cash' = 'form';
  readonly amount = new FormControl<number | null>(null);
  constructor() {
    inject(IconService).addIcon(WalletOutline, CreditCardOutline, CheckCircleOutline, InfoCircleOutline, ArrowLeftOutline);
  }
  ngOnInit(): void {
    this.load();
  }
  load(): void {
    this.request?.unsubscribe();
    this.error = '';
    this.loading = true;
    this.step = 'form';
    if (!Number.isInteger(this.allocation?.statementId) || this.allocation.statementId <= 0) {
      this.loading = false;
      this.error = this.locale.text('The payment details are incomplete. Refresh the dashboard and try again.');
      return;
    }
    this.request = this.api
      .getPreview(this.allocation.statementId, this.allocation.apartmentId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (preview) => {
          this.preview = preview;
          this.loading = false;
          this.fullAmount = true;
          this.setValidators();
          this.amount.setValue(this.cents(preview.remainingAmount) / 100);
        },
        error: (error) => {
          this.loading = false;
          this.error = this.locale.text(error.error?.message || error.error?.error || 'Could not load payment details. Please try again.');
        }
      });
  }
  setAmountMode(full: boolean): void {
    if (this.checking || !this.preview?.payable) return;
    this.fullAmount = full;
    this.error = '';
    this.amount.setValue(full ? this.cents(this.preview.remainingAmount) / 100 : null);
    this.amount.markAsUntouched();
  }
  showInstructions(): void {
    this.amount.markAsTouched();
    if (!this.preview?.payable || this.amount.invalid || this.checking) return;
    const chosen = this.amount.value!;
    this.checking = true;
    this.error = '';
    this.request = this.api
      .getPreview(this.preview.statementId, this.preview.apartmentId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.checking = false))
      )
      .subscribe({
        next: (fresh) => {
          this.preview = fresh;
          this.setValidators();
          if (!fresh.payable || this.cents(chosen) > this.cents(fresh.remainingAmount)) {
            if (this.fullAmount) this.amount.setValue(this.cents(fresh.remainingAmount) / 100);
            this.error = this.locale.text('The balance changed. Review the amount before continuing.');
            return;
          }
          this.step = 'cash';
        },
        error: (error) =>
          (this.error = this.locale.text(error.error?.message || error.error?.error || 'Could not load payment details. Please try again.'))
      });
  }
  back(): void {
    this.step = 'form';
    this.error = '';
  }
  close(): void {
    this.activeModal.close({ refresh: true });
  }
  categoryLabel(category: string): string {
    return expenseCategoryLabel(category) || category;
  }
  private setValidators(): void {
    this.amount.setValidators([
      Validators.required,
      Validators.min(0.01),
      Validators.max(this.preview?.remainingAmount || 0),
      Validators.pattern(/^\d+(\.\d{1,2})?$/)
    ]);
    this.amount.updateValueAndValidity();
  }
  private cents(amount: number): number {
    return Math.round((Number(amount) || 0) * 100);
  }
}
