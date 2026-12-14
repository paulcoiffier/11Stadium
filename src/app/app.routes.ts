import { Routes } from '@angular/router';
import { authGuard } from './auth/auth.guard';

export const routes: Routes = [
  { path: 'connexion', loadComponent: () => import('./auth/login.component').then(component => component.LoginComponent), title: '11Stadium – Connexion' },
  { path: '', loadComponent: () => import('./home/dashboard.component').then(component => component.DashboardComponent), canActivate: [authGuard], title: '11Stadium – Tableau de bord' },
  { path: 'billetterie', loadComponent: () => import('./billetterie/billetterie.component').then(component => component.BilletterieComponent), canActivate: [authGuard], title: '11Stadium – Billetterie' },
  { path: 'billetterie/scanner', loadComponent: () => import('./billetterie/scanner.component').then(component => component.ScannerComponent), canActivate: [authGuard], title: '11Stadium – Contrôle d’accès' },
  { path: 'scanner', loadComponent: () => import('./billetterie/scanner.component').then(component => component.ScannerComponent), canActivate: [authGuard], title: '11Stadium – Contrôle d’accès' },
  { path: '**', redirectTo: '' },
];
