import { Routes } from '@angular/router';
import { Workspace } from './workspace';
import { userGuard } from '../guards/user';
import { adminGuard } from '../guards/admin';
import { representativeGuard } from '../guards/representative';
import { unsavedChangesGuard } from '../guards/unsaved-changes';
import { Role } from '../constants/auth';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth/auth-service';

const resolveWorkspaceRedirect = () => {
    const role = inject(AuthService).currentUser()?.role;
    if (role === Role.admin) return 'admin';
    if (role === Role.companyRepresentative) return 'representative';
    return 'portfolio';
};

export const workspaceRoutes: Routes = [
    {
        path: '',
        component: Workspace,
        children: [
            {
                path: '',
                pathMatch: 'full',
                redirectTo: resolveWorkspaceRedirect
            },
            {
                path: 'portfolio',
                canMatch: [userGuard],
                loadComponent: () => import('./pages/portfolio/portfolio').then((module) => module.Portfolio),
                title: 'Portfolio'
            },
            {
                path: 'market',
                canMatch: [userGuard],
                loadComponent: () => import('./pages/market/market').then((module) => module.Market),
                title: 'Market'
            },
            {
                path: 'market/:id',
                canMatch: [userGuard],
                loadComponent: () => import('./pages/market/stock-details/stock-details').then((module) => module.StockDetails),
                title: 'Stock Details'
            },
            {
                path: 'ipo',
                canMatch: [userGuard],
                loadComponent: () => import('./pages/ipo/ipo').then((module) => module.Ipo),
                title: 'IPO Center'
            },
            {
                path: 'order',
                canMatch: [userGuard],
                loadComponent: () => import('./pages/order/order').then((module) => module.Order),
                title: 'Order'
            },
            {
                path: 'wallet',
                canMatch: [userGuard],
                loadComponent: () => import('./pages/wallet/wallet').then((module) => module.Wallet),
                title: 'Wallet'
            },
            {
                path: 'settings',
                canDeactivate: [unsavedChangesGuard],
                loadComponent: () => import('./pages/settings/settings').then((module) => module.Settings),
                title: 'Settings'
            },
            {
                path: 'admin',
                canMatch: [adminGuard],
                loadChildren: () => import('./pages/admin-layout/admin.routes').then((module) => module.adminRoutes)
            },
            {
                path: 'representative',
                canMatch: [representativeGuard],
                loadChildren: () => import('./pages/representative-layout/representative.routes').then((module) => module.representativeRoutes)
            },
            {
                path: '**',
                loadComponent: () => import('./pages/not-found/not-found').then((module) => module.NotFound),
                title: 'Not found'
            }
        ]
    }
];