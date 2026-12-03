import { UiLocaleService } from 'src/app/theme/shared/service/ui-locale.service';
/* eslint-disable @typescript-eslint/no-explicit-any */
// angular import
import { Component, inject, Input, OnInit, ViewChild, effect } from '@angular/core';

// icons
import { IconService } from '@ant-design/icons-angular';
import {
  AlertFill,
  CloseCircleFill,
  DeleteFill,
  DeleteOutline,
  DollarCircleFill,
  DownloadOutline,
  EditFill,
  EyeOutline,
  FileTextFill,
  FileTextOutline,
  HourglassFill,
  LinkOutline,
  MoreOutline,
  PauseCircleFill,
  PlusOutline,
  ReconciliationFill,
  SettingOutline,
  ShoppingFill,
  StopOutline,
  LeftOutline,
  RightOutline,
  CaretDownOutline,
  CaretUpOutline
} from '@ant-design/icons-angular/icons';

// project import
import { SharedModule } from 'src/app/theme/shared/shared.module';

import { TotalExpensesChartComponent } from './total-expenses-chart/total-expenses-chart.component';

import { BuildingSelectorComponent } from './building-selector/building-selector.component';
import { StatusCardsComponent } from './status-cards/status-cards.component';
import { RecentPaymentsComponent } from './recent-payments/recent-payments.component';
import { Router } from '@angular/router';
import { UserPaymentsTableComponent } from './user-payments-table/user-payments-table.component';

import { NgbModal, NgbNav, NgbNavModule } from '@ng-bootstrap/ng-bootstrap';
import { ThemeService } from 'src/app/theme/shared/service/customs-theme.service';
import { ManagerDashboardService } from 'src/app/theme/shared/service/managerDashboard.service';
import { TabNavigationService } from 'src/app/theme/shared/service/TabNavigation.service';
import { BuildingService } from 'src/app/theme/shared/service/building.service';
import { PaymentService } from 'src/app/theme/shared/service/payment.service';
import { ManagerDashboardDTO } from 'src/app/theme/shared/models/managerDashboardDTO';
import { ManagedBuildingDTO } from '../statement-list/building-selector-inline/building-selector-inline.component';
import { PaymentDTO } from 'src/app/theme/shared/models/paymentDTO';
import { StatementUserPaymentDTO } from 'src/app/theme/shared/models/StatementUserPaymentDTO';
import { CommonExpenseStatement } from 'src/app/theme/shared/models/commonExpenseStatement';
import { CommonExpenseStatementService } from 'src/app/theme/shared/service/commonExpensesStatement.service';
import { CalendarService } from 'src/app/theme/shared/service/calendarService.service';
import { PollService } from 'src/app/theme/shared/service/poll.service';
import { StatementChartComponent } from './statement-chart/statement-chart.component';
import { BuildingDTO } from 'src/app/theme/shared/models/buildingDTO';
import { StatementPaymentComponent } from '../statement-list/statement-list-table/statement-payment/statement-payment.component';

@Component({
  selector: 'app-statement-dashboard',
  imports: [
    SharedModule,
    TotalExpensesChartComponent,
    BuildingSelectorComponent,
    StatusCardsComponent,
    RecentPaymentsComponent,
    UserPaymentsTableComponent,
    NgbNavModule,
    StatementChartComponent
  ],
  templateUrl: './statement-dashboard.component.html',
  styleUrl: './statement-dashboard.component.scss'
})
export class StatementDashboardComponent implements OnInit {
  private readonly uiLocale = inject(UiLocaleService);

  private themeService = inject(ThemeService);
  private managerDashboardService = inject(ManagerDashboardService);
  private iconService = inject(IconService);
  private tabNav = inject(TabNavigationService);
  private buildingService = inject(BuildingService);
  private paymentService = inject(PaymentService);
  private modal = inject(NgbModal);
  @ViewChild('nav', { static: false }) nav?: NgbNav;
  @Input() buildingId!: number;
  hasInputBuildingId = false;
  backgroundColor!: string;
  building?: BuildingDTO;

  dashboardData?: ManagerDashboardDTO;
  isManager = false;

  currentBuildingIndex: number = 0;
  activeTab = 1;

  managedBuildings: ManagedBuildingDTO[] = [];
  currentBuilding?: ManagedBuildingDTO;
  announcements: any[] = [];
  recentPayments: PaymentDTO[] = [];
  statementUserPayments: StatementUserPaymentDTO[] = [];
  paymentsLoading = false;
  currentMonthLabel = new Date().toLocaleString(this.uiLocale.locale, { month: 'long', year: 'numeric' });
  statements: CommonExpenseStatement[] = [];
  showBuildingSelector = false;

  polls: any[] = [];
  pollVotes: any[] = [];
  expandedPollId: number | null = null;
  loading = false;
  votesLoading = false;
  //Μετρητές για tabs
  totalCount = 0;
  paidCount = 0;
  pendingCount = 0;
  expiredCount = 0;
  closedCount = 0;
  draftCount = 0;
  selectedStatementId?: number;
  sortField: string = '';
  sortAsc: boolean = true;

  constructor(
    private router: Router,
    private commonExpenseStatementService: CommonExpenseStatementService,
    private calendarService: CalendarService,
    private pollService: PollService
  ) {
    this.iconService.addIcon(
      ...[
        CloseCircleFill,
        DollarCircleFill,
        FileTextFill,
        HourglassFill,
        ReconciliationFill,
        ShoppingFill,
        MoreOutline,
        LinkOutline,
        DownloadOutline,
        FileTextOutline,
        SettingOutline,
        PlusOutline,
        EyeOutline,
        EditFill,
        DeleteOutline,
        LeftOutline,
        RightOutline,
        StopOutline,
        AlertFill,
        DeleteFill,
        PauseCircleFill,
        CaretDownOutline,
        CaretUpOutline
      ]
    );

    effect(() => {
      this.isDarkTheme(this.themeService.isDarkMode());
    });

    const userStr = localStorage.getItem('currentUser');
    if (userStr) {
      const user = JSON.parse(userStr);
      const role = user.role;
      this.isManager = role === 'Admin' || role === 'BuildingManager';
    }
  }

  ngOnInit(): void {
    this.hasInputBuildingId = !!this.buildingId;
    this.loadBuildingsAndManagerDashboard();
  }

  private isDarkTheme(isDark: boolean) {
    this.backgroundColor = isDark ? 'bg-gray-800' : 'bg-gray-200';
  }

  onBuildingSelected(buildingId: number): void {
    if (this.buildingId === buildingId) return; // αν δεν άλλαξε, μην ξαναφορτώνεις

    this.buildingId = buildingId;
    this.dashboardData = undefined;
    this.recentPayments = [];
    this.statementUserPayments = [];
    this.statements = [];
    this.selectedStatementId = undefined;
    this.announcements = [];
    this.polls = [];
    this.loadAll();
    this.loadRecentAnnouncements();
    this.loadPolls();
  }
  loadAll(): void {
    this.loadDashboard();
    this.loadRecentPayments();
    this.loadCurrentMonthPayments();
    this.loadStatementsForBuilding();
  }

  loadStatementsForBuilding(): void {
    if (!this.buildingId) return;

    this.commonExpenseStatementService.getActiveStatementsByBuilding(this.buildingId).subscribe({
      next: (data) => {
        this.statements = data ?? [];
        this.selectedStatementId = undefined;
        this.statementUserPayments = [];
        if (this.statements.length > 0) {
          // Τo πρώτο να είναι το πιο πρόσφατο
          const sorted = [...this.statements].sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime());

          const latest = sorted[0];

          this.statements = sorted;
          this.selectedStatementId = latest.id;

          // φόρτωσε και τα payments του επιλεγμένου
          this.onStatementChange();
        }
      },
      error: (err) => console.error('Σφάλμα φόρτωσης statements', err)
    });
  }
  onStatementChange(): void {
    if (!this.selectedStatementId) return;
    this.paymentService.getUserPaymentsByStatement(this.selectedStatementId).subscribe({
      next: (data) => (this.statementUserPayments = data ?? []),
      error: (err) => console.error('Σφάλμα φόρτωσης πληρωμών statement', err)
    });
  }

  loadDashboard() {
    if (!this.buildingId) return;

    this.managerDashboardService.getDashboardForBuilding(this.buildingId).subscribe({
      next: (data) => {
        console.log('Dashboard data:', data);
        console.log('Monthly stats:', data?.monthlyStats);

        this.dashboardData = data;
      },
      error: (err) => console.error('Σφάλμα φόρτωσης dashboard', err)
    });
  }

  loadRecentPayments(): void {
    if (!this.buildingId) return;
    this.paymentService.getRecentByBuilding(this.buildingId).subscribe({
      next: (data) => (this.recentPayments = data ?? []),

      error: (err) => console.error('Σφάλμα φόρτωσης πρόσφατων πληρωμών', err)
    });
    console.log('Building ID που στέλνω:', this.buildingId);
  }

  loadCurrentMonthPayments(): void {
    if (!this.buildingId) return;
    this.paymentsLoading = true;

    this.paymentService.getLastStatementPayments(this.buildingId).subscribe({
      next: (data) => {
        this.statementUserPayments = data ?? [];
        this.paymentsLoading = false;
      },
      error: (err) => {
        console.error('Σφάλμα φόρτωσης πληρωμών τελευταίου statement', err);
        this.paymentsLoading = false;
      }
    });
  }

  loadBuildingsAndManagerDashboard() {
    this.buildingService.getMyBuildings().subscribe({
      next: (buildings) => {
        this.managedBuildings = buildings ?? [];
        this.showBuildingSelector = this.managedBuildings.length > 1;

        //αν το buildingId ήρθε από parent, κράτα το
        if (this.buildingId) {
          this.currentBuilding = this.managedBuildings.find((b) => b.id === this.buildingId);

          // φόρτωσε ΟΛΑ τώρα που ξέρεις buildingId
          this.loadAll();
          this.loadRecentAnnouncements();
          this.loadPolls();
          return;
        }

        // αλλιώς, fallback στην παλιά συμπεριφορά
        if (this.managedBuildings.length > 0) {
          this.buildingId = this.managedBuildings[0].id;
          this.currentBuilding = this.managedBuildings[0];

          localStorage.setItem('buildingId', this.buildingId.toString());
          this.loadAll();
          this.loadRecentAnnouncements();
          this.loadPolls();
        }
      },
      error: (err) => {
        console.error('Σφάλμα κατά τη λήψη πολυκατοικιών', err);
        this.showBuildingSelector = false;
        this.managedBuildings = [];
      }
    });
  }

  goToTab(tabId: number): void {
    if (this.hasInputBuildingId) {
      this.tabNav.emitTabChange(tabId);
      return;
    }
    this.tabNav.goToTab(tabId);
  }

  goToInvoiceList(): void {
    this.router.navigate(['/statement/list']);
  }

  onEditUser(payment: any): void {
    if (!this.isManager) return;

    if (payment.status === 'PAID') {
      alert(this.uiLocale.text('The user has already fully paid for this document.'));
      return;
    }

    const modalRef = this.modal.open(StatementPaymentComponent, {
      size: 'md',
      backdrop: 'static',
      keyboard: false
    });

    modalRef.componentInstance.payment = {
      ...payment,
      userFullName: `${payment.userFirstName ?? ''} ${payment.userLastName ?? ''}`.trim(),
      statementId: this.selectedStatementId
    };

    modalRef.componentInstance.paymentSaved.subscribe((req: PaymentDTO) => {
      this.paymentsLoading = true;

      this.paymentService.createPayment(req).subscribe({
        next: () => {
          modalRef.close();
          this.onStatementChange();
          this.paymentsLoading = false;
          alert(this.uiLocale.text('Payment submitted successfully!'));
        },
        error: (err) => {
          console.error('Σφάλμα αποθήκευσης πληρωμής:', err);
          modalRef.componentInstance.saving = false;
          modalRef.componentInstance.errorMessage = this.uiLocale.text(err.error?.message || err.error?.error || 'Payment failed. Please try again.');
          this.paymentsLoading = false;
        }
      });
    });
  }

  loadRecentAnnouncements(): void {
    if (!this.buildingId) return;

    this.calendarService.getByBuilding(this.buildingId).subscribe({
      next: (events) => {
        // ταξινόμηση κατά ημερομηνία φθίνουσα
        this.announcements = (events ?? []).sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime()); // π.χ. εμφάνιση 3 πιο πρόσφατων
      },
      error: (err) => console.error('Σφάλμα φόρτωσης ανακοινώσεων:', err)
    });
  }

  goToAllAnnouncements(): void {
    this.router.navigate(['/calendar']); // ή το route που έχεις ορίσει
  }

  loadPolls(): void {
    if (!this.buildingId) {
      this.polls = [];
      return;
    }
    this.loading = true;
    this.pollService.getByBuilding(this.buildingId).subscribe({
      next: (res) => {
        this.polls = (res ?? []).sort((a, b) => b.id - a.id);
        this.loading = false;
      },
      error: (err) => {
        console.error('Σφάλμα φόρτωσης ψηφοφοριών:', err);
        this.loading = false;
      }
    });
  }

  toggleVotes(pollId: number): void {
    if (this.expandedPollId === pollId) {
      this.expandedPollId = null;
      return;
    }
    this.expandedPollId = pollId;
    this.loadVotes(pollId);
  }

  loadVotes(pollId: number): void {
    this.votesLoading = true;
    this.pollService.getVotes(pollId).subscribe({
      next: (res: any[]) => {
        this.pollVotes = res;
        this.votesLoading = false;
      },
      error: (err) => {
        console.error('Σφάλμα φόρτωσης ψήφων:', err);
        this.votesLoading = false;
      }
    });
  }

  onDeactivate(poll: any): void {
    this.pollService.deactivate(poll.id).subscribe({
      next: () => this.loadPolls(),
      error: (err) => console.error('Σφάλμα απενεργοποίησης:', err)
    });
  }

  onView(poll: any): void {
    // μπορείς να κάνεις redirect ή modal
    console.log('Προβολή ψηφοφορίας:', poll);
  }

  onCreatePoll(): void {
    this.router.navigate(['/polls']);
  }

  onSort(field: string) {
    if (this.sortField === field) {
      this.sortAsc = !this.sortAsc;
    } else {
      this.sortField = field;
      this.sortAsc = true;
    }

    this.polls.sort((a, b) => {
      const aValue = a[field];
      const bValue = b[field];

      if (aValue == null) return 1;
      if (bValue == null) return -1;

      return this.sortAsc ? (aValue > bValue ? 1 : -1) : aValue < bValue ? 1 : -1;
    });
  }

  getSortIcon(field: string) {
    if (this.sortField !== field) return '';
    return this.sortAsc ? '▲' : '▼';
  }
}
