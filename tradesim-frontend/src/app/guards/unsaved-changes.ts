import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { Observable } from 'rxjs';
import { DialogService } from '../shared/components/dialog/dialog.service';
import { AuthService } from '../services/auth/auth-service';

export interface HasUnsavedChanges {
    hasUnsavedChanges(): boolean;
}

export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (component) => {
    const authService = inject(AuthService);

    if (!authService.isLoggedIn()) {
        return true;
    }

    if (!component || typeof component.hasUnsavedChanges !== 'function' || !component.hasUnsavedChanges()) {
        return true;
    }

    const dialogService = inject(DialogService);

    return new Observable<boolean>((observer) => {
        dialogService.open({
            title: 'Discard Unsaved Changes?',
            message: 'You have unsaved changes on this page. If you leave now, your changes will be lost.',
            primaryLabel: 'Discard & Leave',
            secondaryLabel: 'Keep Editing',
            primaryVariant: 'danger',
            isBlocking: true,
            showClose: false,
            onPrimary: () => {
                observer.next(true);
                observer.complete();
            },
            onSecondary: () => {
                observer.next(false);
                observer.complete();
            }
        });
    });
};