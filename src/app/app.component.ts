import { CommonModule } from '@angular/common';
import { Component, effect, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './auth/auth.service';
import { ClubContextService } from './clubs/club-context.service';
import { ClubBrandService } from './clubs/club-brand.service';

@Component({
  selector: 'stadium-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css', './sidebar-collapse.css'],
})
export class AppComponent {
  readonly auth = inject(AuthService);
  readonly clubs = inject(ClubContextService);
  readonly brand = inject(ClubBrandService);
  readonly sidebarExpanded = signal(false);
  private readonly router = inject(Router);
  constructor() {
    effect(() => { void this.brand.load(this.clubs.activeClubId()); });
    void this.auth.initialize();
  }
  async logout(): Promise<void> { await this.auth.logout(); await this.router.navigate(['/connexion']); }
  switchClub(event: Event): void {
    this.clubs.selectClub((event.target as HTMLSelectElement).value);
    void this.router.navigateByUrl('/', { skipLocationChange: true }).then(() => this.router.navigate(['/']));
  }
}
