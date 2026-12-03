import { TranslateModule } from '@ngx-translate/core';
import { UiLocaleService } from 'src/app/theme/shared/service/ui-locale.service';
import { inject, Component, EventEmitter, Input, Output, OnInit } from '@angular/core';
/* eslint-disable @typescript-eslint/no-explicit-any */

import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { CommonModule } from '@angular/common';
import { PaymentDTO } from '../../../../../../theme/shared/models/paymentDTO';

@Component({
  selector: 'app-statement-payment',
  standalone: true,
  imports: [TranslateModule, CommonModule, ReactiveFormsModule, FormsModule],
  templateUrl: './statement-payment.component.html'
})
export class StatementPaymentComponent implements OnInit {
  private readonly uiLocale = inject(UiLocaleService);

  @Input() payment: any;
  @Output() paymentSaved = new EventEmitter<PaymentDTO>();

  form!: FormGroup;
  saving = false;
  errorMessage = '';
  private readonly requestKey = crypto.randomUUID();
  fullAmountChecked = true; // ✅ αρχικά επιλεγμένο
  remainingAmount = 0;

  constructor(
    private fb: FormBuilder,
    public activeModal: NgbActiveModal
  ) {}

  ngOnInit(): void {
    console.log('🧾 Received payment data:', this.payment);

    const total = this.payment?.amountToPay ?? 0;
    const paid = this.payment?.paidAmount ?? 0;
    this.remainingAmount = Math.max(0, Math.round((total - paid) * 100) / 100);

    this.form = this.fb.group({
      paymentAmount: [
        { value: this.remainingAmount, disabled: true },
        [Validators.required, Validators.min(0.01), Validators.max(this.remainingAmount)]
      ],
      paymentMethod: ['CASH', Validators.required]
    });
  }

  /** ✅ Ενεργοποίηση / απενεργοποίηση του input */
  onFullAmountToggle(checked: boolean): void {
    this.fullAmountChecked = checked; // ενημερώνουμε ρητά τη μεταβλητή
    const ctrl = this.form.get('paymentAmount');
    if (!ctrl) return;

    if (checked) {
      // Τσεκαρισμένο → πλήρες ποσό και κλειδωμένο
      ctrl.setValue(this.remainingAmount);
      ctrl.disable({ emitEvent: false });
    } else {
      // Ξε-τσεκαρισμένο → ενεργό πεδίο για μερικό ποσό
      ctrl.enable({ emitEvent: false });
      ctrl.setValue(null);
    }
  }

  /** ✅ Αποθήκευση πληρωμής */
  save(): void {
    if (this.saving) return;
    this.errorMessage = '';
    const formValue = this.form.getRawValue();
    const amount = formValue.paymentAmount;

    if (!amount || amount <= 0 || amount > this.remainingAmount || !/^\d+(\.\d{1,2})?$/.test(String(amount))) {
      alert(this.uiLocale.text('Please enter a valid amount.'));
      return;
    }

    const payload: PaymentDTO = {
      userId: this.payment.userId,
      apartmentId: this.payment.apartmentId,
      statementId: this.payment.statementId,
      amount: amount,
      paymentMethod: formValue.paymentMethod,
      requestKey: this.requestKey
    };

    console.log('📤 Αποστολή πληρωμής:', payload);
    this.saving = true;
    this.paymentSaved.emit(payload);
  }
}
