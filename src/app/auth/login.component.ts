import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';

@Component({ selector: 'stadium-login', standalone: true, imports: [CommonModule, FormsModule], templateUrl: './login.component.html', styleUrl: './login.component.css' })
export class LoginComponent {
  private readonly auth = inject(AuthService); private readonly router = inject(Router);
  email = ''; password = ''; readonly loading = signal(false); readonly error = signal('');
  async submit(): Promise<void> {
    if (!this.email || !this.password || this.loading()) return;
    this.loading.set(true); this.error.set('');
    try { await this.auth.login(this.email, this.password); await this.router.navigate(['/']); }
    catch (error) { this.error.set(error instanceof Error ? error.message : 'Connexion impossible. Vérifiez vos identifiants.'); }
    finally { this.loading.set(false); }
  }
}
