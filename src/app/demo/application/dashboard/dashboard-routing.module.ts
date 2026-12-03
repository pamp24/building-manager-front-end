// Angular imports
import { NgModule, inject } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

// project import
import { Role } from 'src/app/theme/shared/components/_helpers/role';
import { AuthenticationService } from 'src/app/theme/shared/service/authentication.service';

const routes: Routes = [
  {
    path: '',
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: () => inject(AuthenticationService).getDefaultRouteForRole()
      },
      {
        path: 'default',
        loadComponent: () => import('./default/default.component').then((c) => c.DefaultComponent),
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
      // {
      //   path: 'analytics',
      //   loadComponent: () => import('./default/default.component').then((c) => c.DefaultComponent),
      //   data: {
      //     roles: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident]
      //   }
      // },
      {
        path: 'finance',
        loadComponent: () => import('./finance/finance.component').then((c) => c.FinanceComponent),
        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident]
        }
      },
      {
        path: 'forms-validator',
        loadComponent: () => import('./forms-validator/forms-validator.component').then((c) => c.FormsValidatorComponent),

        data: {
          role: [Role.Admin, Role.User, Role.PropertyManager, Role.BuildingManager, Role.Owner, Role.Resident]
        }
      }
    ]
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class DashboardRoutingModule {}
