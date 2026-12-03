import { subscriptionGuard } from './theme/shared/components/_helpers/subscription.guard';
// Angular Imports
import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

// project import
import { AdminLayoutComponent } from './theme/layout/admin-layout/admin-layout.component';
import { GuestLayouts } from './theme/layout/guest-layout/guest-layout.component';
import { AuthGuardChild } from './theme/shared/components/_helpers/auth.guard';
import { homeGuard } from './theme/shared/components/_helpers/home.guard';
import { SimpleLayouts } from './theme/layout/simple-layout/simple-layout.component';
import { Role } from './theme/shared/components/_helpers/role';

const routes: Routes = [
  {
    path: '',
    component: GuestLayouts,
    children: [
      {
        path: '',
        pathMatch: 'full',
        canActivate: [homeGuard],
        loadComponent: () => import('./demo/pages/landing/landing.component').then((c) => c.LandingComponent)
      },
      {
        path: 'pricing',
        loadComponent: () => import('./demo/pages/pricing/public-pricing.component').then((c) => c.PublicPricingComponent)
      },
      { path: 'faq', loadComponent: () => import('./demo/pages/faq/faq.component').then((c) => c.FaqComponent) },
      { path: 'contact-us', loadComponent: () => import('./demo/pages/contact-us/contact-us.component').then((c) => c.ContactUsComponent) },
      { path: 'contact', redirectTo: '/contact-us', pathMatch: 'full' },
      ...['about', 'features', 'support', 'terms', 'privacy', 'cookies'].map((path) => ({
        path,
        loadComponent: () => import('./demo/pages/public-info/public-info.component').then((c) => c.PublicInfoComponent)
      })),
      {
        path: 'login',
        loadComponent: () => import('./demo/pages/authentication/auth-login/auth-login.component').then((c) => c.AuthLoginComponent)
      },
      {
        path: 'register',
        loadComponent: () =>
          import('./demo/pages/authentication/auth-register/auth-register.component').then((c) => c.AuthRegisterComponent)
      },
      {
        path: 'forgot-password',
        loadComponent: () =>
          import('./demo/pages/authentication/forgot-password/forgot-password.component').then((c) => c.ForgotPasswordComponent)
      },
      {
        path: 'auth',
        loadChildren: () => import('./demo/pages/authentication/authentication.module').then((m) => m.AuthenticationModule),
        data: {}
      },
      {
        path: 'code-verify',
        loadComponent: () => import('./demo/pages/authentication/code-verify/code-verify.component').then((c) => c.CodeVerifyComponent)
      },
      {
        path: 'maintenance',
        canActivateChild: [AuthGuardChild],
        loadChildren: () => import('./demo/pages/maintenance/maintenance.module').then((m) => m.MaintenanceModule),
        data: {
          role: ['Admin', 'User']
        }
      },
      {
        path: 'invite/accept',
        canActivateChild: [AuthGuardChild],
        loadComponent: () => import('./demo/pages/invite-accept/invite-accept.component').then((c) => c.InviteAcceptComponent)
      }
    ]
  },
  {
    path: '',
    component: AdminLayoutComponent,
    canActivateChild: [AuthGuardChild],
    children: [
      {
        path: 'subscription',
        canActivate: [subscriptionGuard],
        loadComponent: () => import('./demo/application/subscription/my-subscription.component').then((c) => c.MySubscriptionComponent),
        data: { role: [Role.BuildingManager, Role.PropertyManager] }
      },
      {
        path: 'dashboard',
        loadChildren: () => import('./demo/application/dashboard/dashboard.module').then((m) => m.DashboardModule),
        data: {
          role: [
            Role.Admin,
            Role.User,
            Role.PropertyManager,
            Role.BuildingManager,
            Role.Owner,
            Role.Resident,
            Role.PropertyAgent,
            Role.AdminAgent
          ]
        }
      },
      {
        path: 'admin',
        loadChildren: () => import('./demo/application/admin-panel/admin-dashboard-panel.module').then((m) => m.AdminDashboardPanelModule),
        data: {
          role: [Role.Admin]
        }
      },
      {
        path: 'pm',
        loadChildren: () =>
          import('./demo/application/property-manager-panel/property-manager-panel.module').then((m) => m.PropertyManagerPanelModule),
        data: { role: [Role.PropertyManager, Role.Admin] }
      },
      {
        path: 'widget/statistics',
        loadComponent: () => import('./demo/widget/statistics/statistics.component').then((c) => c.StatisticsComponent),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      },
      {
        path: 'widget/data',
        loadComponent: () => import('./demo/widget/widget-data/widget-data.component').then((c) => c.WidgetDataComponent),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      },
      {
        path: 'widget/chart',
        loadComponent: () => import('./demo/widget/widget-chart/widget-chart.component').then((c) => c.WidgetChartComponent),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      },
      {
        path: 'online-course',
        loadChildren: () =>
          import('./demo/application/building-manager-panel/online-courses/online-courses.module').then((m) => m.OnlineCoursesModule),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      },
      {
        path: 'membership',
        loadChildren: () =>
          import('./demo/application/building-manager-panel/membership/membership.module').then((m) => m.MembershipModule),
        data: {
          role: [Role.Admin, Role.User]
        }
      },
      {
        path: 'helpdesk',
        loadChildren: () => import('./demo/application/helpdesk/helpdesk.module').then((m) => m.HelpdeskModule),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      },
      {
        path: 'professionals',
        loadChildren: () => import('./demo/application/professionals/professionals.module').then((m) => m.ProfessionalsModule),
        data: {
          role: [
            Role.Admin,
            Role.User,
            Role.PropertyManager,
            Role.BuildingManager,
            Role.Owner,
            Role.Resident,
            Role.PropertyAgent,
            Role.AdminAgent
          ]
        }
      },
      {
        path: 'statement',
        loadChildren: () => import('./demo/application/building-manager-panel/statement/statement.module').then((m) => m.StatementModule),
        data: {
          role: [
            Role.Admin,
            Role.BuildingManager,
            Role.PropertyManager,
            Role.PropertyAgent,
            Role.AdminAgent,
            Role.Owner,
            Role.Resident,
            Role.User
          ]
        }
      },
      {
        path: 'layout',
        loadChildren: () => import('./demo/layouts/layouts.module').then((m) => m.LayoutsModule),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      },
      {
        path: 'chat',
        loadComponent: () => import('./demo/application/chat/chat.component').then((c) => c.ChatComponent),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      },
      {
        path: 'calendar',
        loadChildren: () => import('./demo/application/calender/calendar.module').then((m) => m.CalenderModule),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      },
      {
        path: 'polls',
        loadChildren: () => import('./demo/application/polls/polls.module').then((m) => m.PollsModule),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      },

      {
        path: 'user',
        loadChildren: () => import('./demo/application/user/user.module').then((m) => m.UserModule),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      },
      {
        path: 'customer',
        loadChildren: () => import('./demo/application/customer/customer.module').then((m) => m.CustomerModule),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      },
      {
        path: 'form',
        loadChildren: () => import('./demo/forms/forms-elements/forms-elements.module').then((m) => m.FormsElementsModule),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      },
      {
        path: 'form-plugin',
        loadChildren: () => import('./demo/forms/forms-plugins/forms-plugins.module').then((m) => m.FormsPluginsModule),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      },
      {
        path: 'editor',
        loadChildren: () => import('./demo/forms/text-editors/text-editors.module').then((m) => m.TextEditorsModule),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      },
      {
        path: 'form-layouts',
        loadChildren: () => import('./demo/forms/forms-layouts/forms-layouts.module').then((m) => m.FormsLayoutsModule),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      },
      {
        path: 'file-upload',
        loadChildren: () => import('./demo/forms/file-upload/file-upload.module').then((m) => m.FileUploadModule),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      },
      {
        path: 'form/form-validator',
        loadComponent: () => import('./demo/forms/forms-validator/forms-validator.component'),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      },
      {
        path: 'images-cropper',
        loadComponent: () => import('./demo/forms/image-cropper/image-cropper.component').then((c) => c.ImageCropperComponent),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      },
      {
        path: 'bootstrap-table',
        loadChildren: () => import('./demo/table/bootstrap-table/bootstrap-table.module').then((m) => m.BootstrapTableModule),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      },
      // {
      //   path: 'data-table',
      //   loadComponent: () => import('./demo/table/tbl-datatable/tbl-datatable.component').then((c) => c.TblDatatableComponent),
      //   data: {
      //     role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident]
      //   }
      // },
      {
        path: 'apex-chart',
        loadComponent: () => import('./demo/chart/apex-chart/apex-chart.component').then((c) => c.ApexChartComponent),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      },
      {
        path: 'price',
        loadComponent: () => import('./demo/application/price/price.component').then((c) => c.PriceComponent),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      },
      {
        path: 'sample-page',
        loadComponent: () => import('./demo/others/sample-page/sample-page.component').then((c) => c.SamplePageComponent),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      },
      {
        path: 'payment/complete',
        loadComponent: () =>
          import('./demo/application/payment/payment-status/payment-status.component').then((c) => c.PaymentStatusComponent),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident, Role.PropertyAgent]
        }
      }
    ]
  },
  {
    path: '',
    component: SimpleLayouts,
    children: [
      {
        path: 'components',
        loadChildren: () => import('./theme/layout/simple-layout/com-navigation/com-navigation.module').then((m) => m.ComNavigationModule)
      }
    ]
  },
  {
    path: 'unauthorized',
    loadComponent: () =>
      import('./demo/pages/maintenance/unauthorize-error/unauthorize-error.component').then((c) => c.UnauthorizeErrorComponent)
  },
  {
    path: '**',
    loadComponent: () => import('./demo/pages/maintenance/error/error.component').then((c) => c.ErrorComponent)
  }
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule {}
