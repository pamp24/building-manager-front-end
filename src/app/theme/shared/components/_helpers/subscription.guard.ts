import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthenticationService } from '../../service/authentication.service';
export const subscriptionGuard: CanActivateFn = () => {
  const auth = inject(AuthenticationService),
    router = inject(Router);
  if (!auth.isLoggedIn()) return router.createUrlTree(['/login'], { queryParams: { returnUrl: '/subscription' } });
  return ['BuildingManager', 'PropertyManager'].includes(auth.currentUserValue?.role || '') || router.createUrlTree(['/dashboard/default']);
};
