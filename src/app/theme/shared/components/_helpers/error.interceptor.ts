import { DOCUMENT } from '@angular/common';
import { Inject, Injectable } from '@angular/core';
import { HttpRequest, HttpHandler, HttpEvent, HttpInterceptor } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { isOikioApiRequest } from './api-request-url';
@Injectable()
export class JwtInterceptor implements HttpInterceptor {
  constructor(@Inject(DOCUMENT) private readonly document: Document) {}

  intercept(request: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    if (!isOikioApiRequest(request.url, environment.apiUrl, this.document.baseURI) || request.headers.has('Authorization')) {
      return next.handle(request);
    }

    const token = localStorage.getItem('token') || sessionStorage.getItem('token');

    if (token) {
      request = request.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`
        }
      });
    }

    return next.handle(request);
  }
}
