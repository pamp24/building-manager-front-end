import { SubscriptionAnalyticsComponent } from 'src/app/theme/shared/components/subscription-analytics/subscription-analytics.component';
import { Component, OnInit, DestroyRef, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { SharedModule } from '../../shared.module';
import { AdminFinanceService, SubscriptionOverview } from '../../service/admin-finance.service';
@Component({
  selector: 'app-subscription-summary',
  imports: [SharedModule, RouterLink, SubscriptionAnalyticsComponent],
  template: `
    <app-subscription-analytics [compact]="true" />
    <section class="card subscription-summary">
      <div class="card-body">
        <div class="d-flex justify-content-between align-items-start gap-3 mb-3 flex-wrap">
          <div>
            <h5>{{ 'Subscriptions and revenue' | translate }}</h5>
            <p class="text-muted mb-0">{{ 'Current subscription activity and confirmed collections.' | translate }}</p>
          </div>
          <a routerLink="/admin/finance" class="btn btn-sm btn-outline-primary">{{ 'View subscription finances' | translate }}</a>
        </div>
        <p *ngIf="loading" role="status">{{ 'Loading subscription finances...' | translate }}</p>
        <div *ngIf="error" class="alert alert-danger" role="alert">
          {{ 'Could not load subscription finances. Please try again.' | translate }}
          <button class="btn btn-sm btn-outline-danger" (click)="load()">{{ 'Retry' | translate }}</button>
        </div>
        <div class="row g-3" *ngIf="overview as o">
          <div class="col-sm-6 col-xl-3">
            <div class="summary-stat">
              <span>{{ 'Active subscriptions' | translate }}</span>
              <strong>{{ o.activeSubscriptions }}</strong>
              <small>{{ 'Paid plans' | translate }}: {{ o.paidSubscriptions }} · {{ 'Free' | translate }}: {{ o.freeSubscriptions }}</small>
            </div>
          </div>
          <div class="col-sm-6 col-xl-3">
            <div class="summary-stat">
              <span>{{ 'Collected this month' | translate }}</span>
              <strong>{{ o.collectedThisMonthCents / 100 | currency: 'EUR' }}</strong>
              <small>{{ o.asOf | date: 'MMMM yyyy' }}</small>
            </div>
          </div>
          <div class="col-sm-6 col-xl-3">
            <div class="summary-stat">
              <span>{{ 'Monthly equivalent' | translate }}</span>
              <strong>{{ o.monthlyEquivalentCents / 100 | currency: 'EUR' }}</strong>
              <small>{{ 'Active paid subscriptions, including VAT' | translate }}</small>
            </div>
          </div>
          <div class="col-sm-6 col-xl-3">
            <div class="summary-stat">
              <span>{{ 'Awaiting payment' | translate }}</span>
              <strong>{{ o.pendingSubscriptions }}</strong>
              <small>{{ 'Expiring within 30 days' | translate }}: {{ o.expiringSoon }}</small>
            </div>
          </div>
        </div>
        <p *ngIf="overview && !overview.totalSubscriptions" class="text-muted mt-3 mb-0">{{ 'No subscriptions found.' | translate }}</p>
      </div>
    </section>
  `,
  styles: [
    `
      .subscription-summary {
        border-radius: 18px;
      }
      .summary-stat {
        height: 100%;
        padding: 18px;
        border: 1px solid var(--bs-border-color);
        border-radius: 14px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        min-width: 0;
      }
      .summary-stat span,
      .summary-stat small {
        color: var(--bs-secondary-color);
        font-size: 12px;
      }
      .summary-stat strong {
        font-size: 26px;
        overflow-wrap: anywhere;
      }
      .summary-stat small {
        font-size: 11px;
      }
    `
  ]
})
export class SubscriptionSummaryComponent implements OnInit {
  private readonly api = inject(AdminFinanceService);
  private readonly destroyRef = inject(DestroyRef);
  overview: SubscriptionOverview | null = null;
  loading = false;
  error = false;
  ngOnInit() {
    this.load();
  }
  load() {
    this.loading = true;
    this.error = false;
    this.api
      .overview()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.loading = false))
      )
      .subscribe({
        next: (o) => (this.overview = o),
        error: () => {
          this.overview = null;
          this.error = true;
        }
      });
  }
}
