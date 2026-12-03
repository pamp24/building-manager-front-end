import { finalize } from 'rxjs';
import { EXPENSE_CATEGORIES } from 'src/app/theme/shared/models/expense-categories';
import { ExpenseReceiptFieldComponent } from 'src/app/theme/shared/components/expense-receipt-field/expense-receipt-field.component';
import { UiLocaleService } from 'src/app/theme/shared/service/ui-locale.service';
// angular import
import { Component, inject, OnInit } from '@angular/core';

// project import
import { SharedModule } from 'src/app/theme/shared/shared.module';
// icons
import { IconService } from '@ant-design/icons-angular';
import { CloseOutline, DeleteOutline, EditOutline, PlusOutline } from '@ant-design/icons-angular/icons';

// bootstrap import

import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, FormGroup, FormArray } from '@angular/forms';
import { Validators } from 'ngx-editor';
import { CommonExpenseStatement } from 'src/app/theme/shared/models/commonExpenseStatement';
import { ApartmentDTO } from 'src/app/theme/shared/models/apartmentDTO';
import { compareApartments } from 'src/app/theme/shared/models/apartment-order';
import { ManagerDTO } from 'src/app/theme/shared/models/managerDTO';
import { BuildingDTO } from 'src/app/theme/shared/models/buildingDTO';
import { CommonExpenseStatementService } from 'src/app/theme/shared/service/commonExpensesStatement.service';
import { BuildingService } from 'src/app/theme/shared/service/building.service';
import { ApartmentService } from 'src/app/theme/shared/service/apartment.service';

@Component({
  selector: 'app-statement-edit',
  imports: [SharedModule, ExpenseReceiptFieldComponent],
  templateUrl: './statement-edit.component.html',
  styleUrl: './statement-edit.component.scss'
})
export class StatementEditComponent implements OnInit {
  private readonly uiLocale = inject(UiLocaleService);

  private iconService = inject(IconService);
  private fb = inject(FormBuilder);
  statementId!: number;
  statement!: CommonExpenseStatement;
  selectedApartments: ApartmentDTO[] = [];
  manager: ManagerDTO | null = null;

  selectedBuilding: BuildingDTO | null = null;

  form: FormGroup = this.fb.group({
    code: ['', Validators.required],
    type: ['', Validators.required],
    month: ['', Validators.required],
    startDate: ['', Validators.required],
    endDate: ['', Validators.required],
    discountPercent: [0],
    taxPercent: [0],
    description: [''],
    items: this.fb.array([])
  });

  readonly expenseCategories = EXPENSE_CATEGORIES;
  activeUploads = 0;
  saving = false;
  saveError = '';

  constructor(
    private commonExpenseStatementService: CommonExpenseStatementService,
    private buildingService: BuildingService,
    private apartmentService: ApartmentService,
    private route: ActivatedRoute,
    private router: Router
  ) {
    this.iconService.addIcon(...[EditOutline, PlusOutline, CloseOutline, DeleteOutline]);
  }

  ngOnInit(): void {
    this.statementId = +this.route.snapshot.paramMap.get('id')!;
    console.log('Edit statement with id:', this.statementId);

    this.commonExpenseStatementService.getStatementById(this.statementId).subscribe({
      next: (data) => {
        this.statement = data;
        this.loadForm(data);

        if (data.buildingId) {
          this.buildingService.getBuilding(data.buildingId).subscribe({
            next: (building) => {
              this.selectedBuilding = building;
              this.buildingService.getBuildingManager(building.id).subscribe({
                next: (mgr) => (this.manager = mgr)
              });
            }
          });

          this.apartmentService.getApartmentsByBuilding(data.buildingId).subscribe({
            next: (allApts) => {
              this.selectedApartments = [...allApts].sort(compareApartments);
              console.log('Διαμερίσματα:', this.selectedApartments);
            }
          });
        }
      },
      error: (err) => console.error('Σφάλμα φόρτωσης statement', err)
    });
  }

  loadForm(statement: CommonExpenseStatement) {
    this.form.patchValue({
      code: statement.code,
      type: statement.type,
      month: statement.month,
      startDate: statement.startDate,
      endDate: statement.endDate,
      discountPercent: statement.discountPercent,
      taxPercent: statement.taxPercent,
      description: statement.description
    });

    // καθάρισε και ξαναγέμισε τα items
    this.items.clear();
    statement.items.forEach((item) => {
      this.items.push(
        this.fb.group({
          id: [item.id],
          category: [item.category, Validators.required],
          descriptionItem: [item.descriptionItem, Validators.required],
          price: [item.price, Validators.required],
          expenseAccount: [item.expenseAccount || statement.expenseAccount || 'CASH', Validators.required],
          receiptId: [item.receiptId || null],
          receiptName: [item.receiptName || ''],
          selectedApartmentIds: [item.selectedApartmentIds || []]
        })
      );
    });
  }

  onUpdate() {
    if (this.activeUploads || this.saving) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      alert(this.uiLocale.text('Please fill in all mandatory fields!'));
      return;
    }

    const payload = {
      ...this.form.value,
      id: this.statementId,
      subTotal: this.subTotal,
      total: this.total
    };

    this.saving = true;
    this.commonExpenseStatementService
      .updateStatement(this.statementId, payload)
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: (updated) => {
          alert(this.uiLocale.text('The document has been updated!'));
          console.log('Updated:', updated);
          this.router.navigate(['/statement/list']);
        },
        error: (err) => {
          console.error('Σφάλμα ενημέρωσης:', err);
          alert(this.uiLocale.text('Error updating!'));
        }
      });
  }

  get items(): FormArray {
    return this.form.get('items') as FormArray;
  }

  hasCategory(category: string): boolean {
    return this.expenseCategories.some((item) => item.value === category);
  }

  missingApartmentIds(ids: number[] | null): number[] {
    return (ids || []).filter((id) => !this.selectedApartments.some((apartment) => apartment.id === id));
  }

  get subTotal(): number {
    return this.items.controls.reduce((sum, ctrl) => {
      const price = ctrl.get('price')?.value || 0;
      return sum + price;
    }, 0);
  }

  get discount(): number {
    return (this.subTotal * (this.form.get('discountPercent')?.value || 0)) / 100;
  }

  get tax(): number {
    return ((this.subTotal - this.discount) * (this.form.get('taxPercent')?.value || 0)) / 100;
  }

  get total(): number {
    return this.subTotal - this.discount + this.tax;
  }

  createItem(): FormGroup {
    return this.fb.group({
      category: ['', Validators.required], // <-- ΕΔΩ
      descriptionItem: ['', Validators.required],
      price: [0, Validators.required],
      expenseAccount: ['CASH', Validators.required],
      receiptId: [null],
      receiptName: [''],
      selectedApartmentIds: [[]]
    });
  }

  addItem() {
    this.items.push(this.createItem());
  }
  removeItem(i: number) {
    // τουλάχιστον ένα item πρέπει να υπάρχει
    if (this.items.length === 1 && i === 0) {
      return;
    }
    this.items.removeAt(i);
  }
  goBack() {
    this.router.navigate(['/statement/list']);
  }
}
