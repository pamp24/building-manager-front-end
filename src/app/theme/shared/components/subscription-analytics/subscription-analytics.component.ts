import { Component, Input, Output, EventEmitter, OnInit, OnChanges, SimpleChanges, DestroyRef, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize, Subscription } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SharedModule } from '../../shared.module';
import { AdminFinanceService, SubscriptionAnalytics } from '../../service/admin-finance.service';
import { planName } from '../../service/pricing.service';
@Component({
  selector: 'app-subscription-analytics',
  imports: [SharedModule, RouterLink],
  templateUrl: './subscription-analytics.component.html',
  styles: [
    `
      :host {
        display: block;
        margin-bottom: 24px;
      }
      .analytics-panel {
        border: 1px solid var(--bs-border-color);
        border-radius: 18px;
        padding: 24px;
        background: var(--bs-body-bg);
      }
      .analytics-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 14px;
      }
      .analytics-stat {
        padding: 18px;
        border: 1px solid var(--bs-border-color);
        border-radius: 12px;
        min-width: 0;
      }
      .analytics-stat span,
      .analytics-stat small {
        display: block;
        color: var(--bs-secondary-color);
        font-size: 12px;
      }
      .analytics-stat strong {
        display: block;
        font-size: 27px;
        margin: 12px 0;
        overflow-wrap: anywhere;
      }
      .analytics-note {
        font-size: 12px;
        color: var(--bs-secondary-color);
      }
      .distribution {
        height: 7px;
        background: var(--bs-tertiary-bg);
        border-radius: 8px;
        margin-top: 7px;
        overflow: hidden;
      }
      .distribution > div {
        height: 100%;
        background: var(--bs-primary);
      }
      .table th,
      .table td {
        font-size: 12px;
        vertical-align: middle;
      }
      .table th {
        white-space: nowrap;
      }
      @media (max-width: 767px) {
        .analytics-grid {
          grid-template-columns: 1fr;
        }
        .analytics-panel {
          padding: 18px;
        }
      }
    `
  ]
})
export class SubscriptionAnalyticsComponent implements OnInit, OnChanges {
  @Output() reportChange = new EventEmitter<SubscriptionAnalytics | null>();
  @Input() compact = false;
  @Input() year = new Date().getFullYear();
  private readonly api = inject(AdminFinanceService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  report: SubscriptionAnalytics | null = null;
  loading = false;
  error = false;
  readonly planName = planName;
  ngOnInit() {
    this.load();
  }
  ngOnChanges(changes: SimpleChanges) {
    if (changes['year'] && !changes['year'].firstChange) this.load();
  }
  load() {
    this.request?.unsubscribe();
    this.loading = true;
    this.error = false;
    this.report = null;
    this.reportChange.emit(null);
    this.request = this.api
      .analytics(this.year)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.loading = false))
      )
      .subscribe({
        next: (r) => {
          this.report = r;
          this.reportChange.emit(r);
        },
        error: () => {
          this.error = true;
          this.reportChange.emit(null);
        }
      });
  }
}
