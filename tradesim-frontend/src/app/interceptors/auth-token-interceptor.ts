import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, finalize, map, Observable, shareReplay, switchMap, throwError } from 'rxjs';
import { environment } from '../../environment/environment';
import { AuthService } from '../services/auth/auth-service';

let refreshToken$: Observable<string | null> | null = null;

const PUBLIC_AUTH_ENDPOINTS = [
    '/auth/login',
    '/auth/demo-accounts',
    '/auth/demo-login',
    '/auth/register',
    '/auth/reactivate',
    '/auth/refresh',
    '/auth/otp/send',
    '/auth/password/reset',
    '/forex/currencies',
    '/forex/countries',
    '/forex/country-currency'
];

function addTokenHeader(request: HttpRequest<unknown>, tokenString: string | null): HttpRequest<unknown> {
    return request.clone({
        setHeaders: { Authorization: `Bearer ${tokenString}` }
    });
}

export const authTokenInterceptor: HttpInterceptorFn = (req, next) => {
    const authService = inject(AuthService);

    const isApiRequest = req.url.startsWith(environment.apiBaseURL);
    const isPublicAuthRequest = PUBLIC_AUTH_ENDPOINTS.some(endpoint => req.url.includes(endpoint));
    const isLogoutRequest = req.url.includes('/auth/logout');
    const token = authService.getAccessToken();

    const authRequest = isApiRequest && !isPublicAuthRequest && token ? addTokenHeader(req, token) : req;

    return next(authRequest).pipe(
        catchError((error) => {
            if (error instanceof HttpErrorResponse && error.status === 401 && isApiRequest && !isPublicAuthRequest && !isLogoutRequest) {
                if (!refreshToken$) {
                    refreshToken$ = authService.refreshSession().pipe(
                        map(() => authService.getAccessToken()),
                        catchError((refreshError) => {
                            authService.logout().subscribe();
                            return throwError(() => refreshError);
                        }),
                        finalize(() => {
                            refreshToken$ = null;
                        }),
                        shareReplay(1)
                    );
                }

                return refreshToken$.pipe(
                    switchMap((newToken) => next(addTokenHeader(req, newToken)))
                );
            }

            return throwError(() => error);
        })
    );
};