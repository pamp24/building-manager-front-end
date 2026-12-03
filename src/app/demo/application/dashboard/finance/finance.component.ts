import { ActivatedRoute } from '@angular/router';
import { EXPENSE_CATEGORIES, expenseCategoryLabel } from 'src/app/theme/shared/models/expense-categories';
import { ExpenseReceiptService } from 'src/app/theme/shared/service/expense-receipt.service';
import { Component, DestroyRef, TemplateRef, inject, OnInit, OnDestroy } from '@angular/core';
import { AbstractControl, FormBuilder, ValidationErrors, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription, finalize } from 'rxjs';
import { NgbModal, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';
import { SharedModule } from 'src/app/theme/shared/shared.module';
import { UiLocaleService } from 'src/app/theme/shared/service/ui-locale.service';
import { AuthenticationService } from 'src/app/theme/shared/service/authentication.service';
import { FinanceService } from 'src/app/theme/shared/service/finance.service';
import {
  FinanceBuildingOption,
  TreasuryAccount,
  TreasuryEntry,
  TreasuryEntryRequest,
  TreasuryFilters,
  TreasuryKind,
  TreasurySnapshot,
  UnrecordedCash,
  TreasuryDebt
} from 'src/app/theme/shared/models/treasury.model';

function validIban(control: AbstractControl): ValidationErrors | null {
  const text = String(control.value || '')
    .replace(/\s/g, '')
    .toUpperCase();
  if (!text) return null;
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(text)) return { iban: true };
  let remainder = 0;
  for (const char of text.slice(4) + text.slice(0, 4)) {
    const value = /\d/.test(char) ? Number(char) : char.charCodeAt(0) - 55;
    remainder = (remainder * (value < 10 ? 10 : 100) + value) % 97;
  }
  return remainder === 1 ? null : { iban: true };
}

function hasBeneficiary(group: AbstractControl): ValidationErrors | null {
  return group.get('iban')?.value?.trim() && !group.get('beneficiary')?.value?.trim() ? { beneficiary: true } : null;
}

const amount = [Validators.required, Validators.min(0), Validators.max(9999999999.99), Validators.pattern(/^\d+(\.\d{1,2})?$/)];
const positiveAmount = [Validators.required, Validators.min(0.01), Validators.max(9999999999.99), Validators.pattern(/^\d+(\.\d{1,2})?$/)];

@Component({
  selector: 'app-finance',
  imports: [SharedModule],
  templateUrl: './finance.component.html',
  styleUrl: './finance.component.scss'
})
export class FinanceComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(FinanceService);
  private readonly receipts = inject(ExpenseReceiptService);
  downloadingReceipt: string | null = null;
  private readonly auth = inject(AuthenticationService);
  private readonly locale = inject(UiLocaleService);
  private readonly modal = inject(NgbModal);
  private readonly destroyRef = inject(DestroyRef);
  private treasuryRequest?: Subscription;
  private duesRequest?: Subscription;
  private reconciliationRequest?: Subscription;
  private dialog?: NgbModalRef;
  private requestKey = '';
  private reversing?: TreasuryEntry;

  unrecordedCash: UnrecordedCash[] = [];
  reconciliationError = '';
  reconcilingId: number | null = null;
  buildings: FinanceBuildingOption[] = [];
  buildingId: number | null = null;
  data: TreasurySnapshot | null = null;
  loading = true;
  buildingsLoading = true;
  saving = false;
  duesLoading = false;
  duesLoaded = false;
  error = '';
  formError = '';
  duesError = '';
  private successTimer?: ReturnType<typeof setTimeout>;
  private successMessage = '';
  get success(): string {
    return this.successMessage;
  }
  set success(value: string) {
    clearTimeout(this.successTimer);
    this.successMessage = value;
    if (value)
      this.successTimer = setTimeout(() => {
        this.successMessage = '';
      }, 5000);
  }
  tab: 'treasury' | 'dues' = 'treasury';
  readonly today = this.localToday();
  readonly kinds: TreasuryKind[] = ['INCOME', 'EXPENSE', 'TRANSFER', 'OPENING', 'REVERSAL'];
  readonly categories = EXPENSE_CATEGORIES.map((category) => category.value);
  readonly filters = this.fb.nonNullable.group({
    search: ['', Validators.maxLength(120)],
    kind: ['' as TreasuryKind | ''],
    account: ['' as TreasuryAccount | ''],
    from: [''],
    to: ['']
  });
  page = 0;
  readonly pageSize = 10;

  readonly setupForm = this.fb.nonNullable.group(
    {
      openingDate: [this.today, Validators.required],
      bankBalance: [0, amount],
      cashBalance: [0, amount],

      bankName: ['', Validators.maxLength(120)],
      beneficiary: ['', Validators.maxLength(160)],
      iban: ['', [Validators.maxLength(42), validIban]]
    },
    { validators: hasBeneficiary }
  );

  readonly settingsForm = this.fb.nonNullable.group(
    {
      bankName: ['', Validators.maxLength(120)],
      beneficiary: ['', Validators.maxLength(160)],
      iban: ['', [Validators.maxLength(42), validIban]]
    },
    { validators: hasBeneficiary }
  );

  readonly entryForm = this.fb.nonNullable.group({
    kind: ['INCOME' as TreasuryEntryRequest['kind'], Validators.required],
    account: ['BANK' as TreasuryAccount, Validators.required],
    amount: [0, positiveAmount],
    occurredOn: [this.today, Validators.required],
    category: ['OTHER', Validators.required],
    description: ['', [Validators.required, Validators.maxLength(500), Validators.pattern(/.*\S.*/)]],
    reference: ['', Validators.maxLength(120)]
  });

  debts: TreasuryDebt[] = [];
  readonly receiptForm = this.fb.nonNullable.group({
    debtId: [0, [Validators.required, Validators.min(1)]],
    account: ['CASH' as TreasuryAccount, Validators.required],
    amount: [0, positiveAmount],
    occurredOn: [this.today, Validators.required],
    reference: ['', Validators.maxLength(120)]
  });

  readonly reversalForm = this.fb.nonNullable.group({
    reason: ['', [Validators.required, Validators.maxLength(500), Validators.pattern(/.*\S.*/)]]
  });

  private readonly route = inject(ActivatedRoute);

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const buildingId = Number(params.get('buildingId'));
      if (buildingId && buildingId !== this.buildingId && this.buildings.some((building) => building.id === buildingId))
        this.selectBuilding(buildingId);
    });
    this.loadBuildings();
  }

  ngOnDestroy(): void {
    clearTimeout(this.successTimer);
    this.treasuryRequest?.unsubscribe();
    this.duesRequest?.unsubscribe();
    this.reconciliationRequest?.unsubscribe();
    this.dialog?.dismiss();
  }

  loadBuildings(): void {
    this.buildingsLoading = true;
    this.error = '';
    this.api
      .getBuildings()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (buildings) => {
          this.buildings = buildings ?? [];
          this.buildingsLoading = false;
          const preferred =
            Number(this.route.snapshot.queryParamMap.get('buildingId')) ||
            this.auth.currentUserValue?.currentBuildingId ||
            Number(localStorage.getItem('buildingId'));
          this.buildingId = this.buildings.find((b) => b.id === preferred)?.id ?? this.buildings[0]?.id ?? null;
          if (this.buildingId) this.selectBuilding(this.buildingId);
          else this.loading = false;
        },
        error: (error) => {
          this.buildingsLoading = false;
          this.loading = false;
          this.error = this.errorMessage(error);
        }
      });
  }

  selectBuilding(id: number): void {
    this.treasuryRequest?.unsubscribe();
    this.duesRequest?.unsubscribe();
    this.reconciliationRequest?.unsubscribe();
    this.buildingId = Number(id);
    this.data = null;
    this.debts = [];
    this.unrecordedCash = [];
    this.reconciliationError = '';
    this.duesLoaded = false;
    this.duesError = '';
    this.success = '';
    this.page = 0;
    this.filters.reset();
    this.loadTreasury();
    if (this.tab === 'dues') this.loadDues();
  }

  loadTreasury(): void {
    if (!this.buildingId) return;
    this.treasuryRequest?.unsubscribe();
    this.loading = true;
    this.error = '';
    const filters: TreasuryFilters = { ...this.filters.getRawValue(), page: this.page, size: this.pageSize };
    this.treasuryRequest = this.api
      .getTreasury(this.buildingId, filters)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.data = data;
          this.loading = false;
          this.loadUnrecordedCash();
        },
        error: (error) => {
          this.loading = false;
          this.error = this.errorMessage(error);
        }
      });
  }

  loadUnrecordedCash(): void {
    if (!this.data?.canManage || !this.data.initialized) return;
    this.reconciliationRequest?.unsubscribe();
    this.reconciliationError = '';
    this.reconciliationRequest = this.api
      .getUnrecordedCash(this.data.buildingId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => (this.unrecordedCash = rows),
        error: (error) => (this.reconciliationError = this.errorMessage(error))
      });
  }

  importCashPayment(payment: UnrecordedCash): void {
    if (!this.data?.canManage || this.reconcilingId !== null) return;
    this.reconcilingId = payment.id;
    this.reconciliationError = '';
    this.api
      .importCashPayment(this.data.buildingId, payment.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.reconcilingId = null))
      )
      .subscribe({
        next: () => {
          this.success = this.locale.text('Transaction recorded.');
          this.loadTreasury();
        },
        error: (error) => (this.reconciliationError = this.errorMessage(error))
      });
  }

  applyFilters(): void {
    const { from, to } = this.filters.getRawValue();
    if (this.filters.invalid || (from && to && from > to)) {
      this.error = this.locale.text('Check the search filters.');
      return;
    }
    this.page = 0;
    this.loadTreasury();
  }

  resetFilters(): void {
    this.filters.reset();
    this.page = 0;
    this.loadTreasury();
  }

  changePage(page: number): void {
    if (this.loading || !this.data || page < 0 || page >= this.data.totalPages) return;
    this.page = page;
    this.loadTreasury();
  }

  selectTab(tab: 'treasury' | 'dues'): void {
    this.tab = tab;
    if (tab === 'dues' && !this.duesLoaded) this.loadDues();
  }

  loadDues(): void {
    if (!this.buildingId) return;
    this.duesRequest?.unsubscribe();
    this.duesLoading = true;
    this.duesError = '';
    this.duesRequest = this.api
      .getDebts(this.buildingId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (debts) => {
          this.debts = debts;
          this.duesLoading = false;
          this.duesLoaded = true;
        },
        error: (error) => {
          this.duesLoading = false;
          this.duesError = this.errorMessage(error);
        }
      });
  }

  get unpaidDebts(): TreasuryDebt[] {
    return this.debts.filter((d) => d.remaining > 0);
  }

  movementMode: 'receipt' | 'entry' = 'receipt';

  selectMovementMode(mode: 'receipt' | 'entry'): void {
    if (this.saving) return;
    this.movementMode = mode;
    this.formError = '';
  }

  openReceipt(template: TemplateRef<unknown>): void {
    if (!this.data?.canManage || !this.data.initialized) return;
    this.movementMode = 'receipt';
    this.resetEntry();
    this.receiptForm.reset({ debtId: 0, account: 'CASH', amount: 0, occurredOn: this.today, reference: '' });
    this.loadDues();
    this.openDialog(template);
  }

  chooseDebt(): void {
    const debt = this.debts.find((d) => d.id === Number(this.receiptForm.controls.debtId.value));
    this.receiptForm.controls.amount.setValue(debt?.remaining ?? 0);
  }

  saveReceipt(): void {
    this.receiptForm.markAllAsTouched();
    if (this.receiptForm.invalid || !this.data || this.saving || this.duesLoading || this.duesError) return;
    const value = this.receiptForm.getRawValue();
    const debt = this.debts.find((d) => d.id === Number(value.debtId));
    if (!debt || value.amount > debt.remaining) {
      this.formError = this.locale.text('The payment exceeds the remaining debt. Reload the debts.');
      return;
    }
    if (!this.checkDate(value.occurredOn, this.data.openingDate)) return;
    this.write(
      this.api.recordReceipt(this.data.buildingId, { ...value, debtId: Number(value.debtId), requestKey: this.requestKey }),
      'Payment recorded.'
    );
  }

  openSetup(template: TemplateRef<unknown>): void {
    if (!this.data?.canManage || this.data.initialized) return;
    this.setupForm.reset({
      openingDate: this.today,
      bankBalance: 0,
      cashBalance: 0,

      bankName: '',
      beneficiary: '',
      iban: ''
    });
    this.openDialog(template);
  }

  openSettings(template: TemplateRef<unknown>): void {
    if (!this.data?.canManage || !this.data.initialized) return;
    this.settingsForm.reset({
      bankName: this.data.bankName ?? '',
      beneficiary: this.data.beneficiary ?? '',
      iban: this.data.iban ?? ''
    });
    this.openDialog(template);
  }

  private resetEntry(): void {
    if (!this.data?.canManage || !this.data.initialized) return;
    this.entryForm.reset({
      kind: 'INCOME',
      account: 'BANK',
      amount: 0,
      occurredOn: this.today,
      category: 'OTHER',
      description: '',
      reference: ''
    });
  }

  openReversal(template: TemplateRef<unknown>, entry: TreasuryEntry): void {
    if (!this.data?.canManage || entry.reversed || entry.kind === 'OPENING' || entry.kind === 'REVERSAL') return;
    this.reversing = entry;
    this.reversalForm.reset();
    this.openDialog(template);
  }

  private openDialog(template: TemplateRef<unknown>): void {
    this.formError = '';
    this.requestKey = crypto.randomUUID();
    this.dialog = this.modal.open(template, { centered: true, size: 'lg', backdrop: 'static', keyboard: false });
  }

  saveSetup(): void {
    this.setupForm.markAllAsTouched();
    if (this.setupForm.invalid || !this.data || this.saving) return;
    const value = this.setupForm.getRawValue();
    if (!this.checkDate(value.openingDate)) return;
    this.write(
      this.api.setupTreasury(this.data.buildingId, { ...value, iban: this.normalizeIban(value.iban), requestKey: this.requestKey }),
      'Opening balances recorded.'
    );
  }

  saveSettings(): void {
    this.settingsForm.markAllAsTouched();
    if (this.settingsForm.invalid || !this.data || this.saving) return;
    const value = this.settingsForm.getRawValue();
    this.write(
      this.api.updateTreasurySettings(this.data.buildingId, { ...value, iban: this.normalizeIban(value.iban), version: this.data.version }),
      'Treasury settings saved.'
    );
  }

  saveEntry(): void {
    this.entryForm.markAllAsTouched();
    if (this.entryForm.invalid || !this.data || this.saving) return;
    const value = this.entryForm.getRawValue();
    if (!this.checkDate(value.occurredOn, this.data.openingDate)) return;
    this.write(
      this.api.addTreasuryEntry(this.data.buildingId, {
        ...value,
        description: value.description.trim(),
        reference: value.reference.trim(),
        requestKey: this.requestKey
      }),
      'Transaction recorded.'
    );
  }

  saveReversal(): void {
    this.reversalForm.markAllAsTouched();
    if (this.reversalForm.invalid || !this.data || !this.reversing || this.saving) return;
    this.write(
      this.api.reverseTreasuryEntry(this.data.buildingId, this.reversing.id, this.reversalForm.getRawValue().reason.trim()),
      'Reversal recorded.'
    );
  }

  private write(request: Observable<void>, message: string): void {
    this.saving = true;
    this.formError = '';
    request
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.saving = false))
      )
      .subscribe({
        next: () => {
          this.dialog?.close();
          this.success = this.locale.text(message);
          this.page = 0;
          this.loadTreasury();
          this.loadDues();
        },
        error: (error) => (this.formError = this.errorMessage(error))
      });
  }

  private checkDate(date: string, opening?: string | null): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > this.today || (opening && date < opening)) {
      this.formError = this.locale.text('The date must be between the opening date and today.');
      return false;
    }
    return true;
  }

  private errorMessage(error: HttpErrorResponse): string {
    if (error.status === 0)
      return this.locale.text('The connection was interrupted. Retry in this dialog before entering the transaction again.');
    return this.locale.text(error.error?.message || error.error?.error || 'Could not load financial data. Please try again.');
  }

  downloadReceipt(entry: TreasuryEntry): void {
    if (!entry.receiptId || this.downloadingReceipt) return;
    this.downloadingReceipt = entry.receiptId;
    this.receipts
      .download(entry.receiptId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.downloadingReceipt = null))
      )
      .subscribe({
        next: (blob) => this.receipts.save(blob, entry.receiptName || 'receipt'),
        error: () => (this.error = this.locale.text('Could not download the receipt. Please try again.'))
      });
  }

  kindLabel(kind: TreasuryKind): string {
    return { OPENING: 'Opening balance', INCOME: 'Income', EXPENSE: 'Expense', TRANSFER: 'Internal transfer', REVERSAL: 'Reversal' }[kind];
  }

  categoryLabel(category: string): string {
    const shared = expenseCategoryLabel(category);
    if (shared) return shared;
    return (
      (
        {
          COMMON_CHARGES: 'Common Expenses',
          RESERVE: 'Reserve contribution',
          MAINTENANCE: 'Maintenance',
          UTILITIES: 'Utilities',
          FEES: 'Fees',
          OTHER: 'Other',
          OPENING: 'Opening balance',
          TRANSFER: 'Internal transfer'
        } as Record<string, string>
      )[category] ?? category
    );
  }

  accountLabel(entry: TreasuryEntry): string {
    if (entry.kind === 'TRANSFER' || (entry.kind === 'REVERSAL' && entry.bankDelta && entry.cashDelta))
      return entry.bankDelta < 0 ? 'Bank to cash' : 'Cash to bank';
    return entry.account === 'BANK' ? 'Bank' : 'Cash';
  }

  sign(entry: TreasuryEntry): string {
    const delta = entry.bankDelta + entry.cashDelta;
    return delta > 0 ? '+' : delta < 0 ? '−' : entry.kind === 'TRANSFER' ? '↔' : '';
  }

  statusLabel(status: string): string {
    return ({ PAID: 'Paid', PARTIALLY_PAID: 'Partial', UNPAID: 'Unpaid' } as Record<string, string>)[status] ?? status;
  }

  private normalizeIban(value: string): string {
    return value.replace(/\s/g, '').toUpperCase();
  }

  private localToday(): string {
    const date = new Date();
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }
}
