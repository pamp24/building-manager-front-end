import { Injectable, inject } from '@angular/core';
import { Router, ActivatedRouteSnapshot, RouterStateSnapshot, CanActivateChild, UrlTree } from '@angular/router';
import { AuthenticationService } from '../../service/authentication.service';

@Injectable({ providedIn: 'root' })
export class AuthGuardChild implements CanActivateChild {
  private router = inject(Router);
  private authService = inject(AuthenticationService);

  canActivateChild(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean | UrlTree {
    const currentUser = this.authService.currentUserValue;
    if (!currentUser || !this.authService.isLoggedIn()) {
      return this.router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
    }

    // Every explicit parent restriction still applies to lazy-loaded children.
    const allowed = route.pathFromRoot.every((snapshot) => {
      const data = snapshot.routeConfig?.data ?? snapshot.data;
      const roles: unknown = data['role'] ?? data['roles'];
      return roles === undefined || (Array.isArray(roles) && roles.includes(currentUser.role));
    });
    if (!allowed) return this.router.createUrlTree(['/unauthorized']);
    return true;
  }
}
