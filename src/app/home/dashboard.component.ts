import { CommonModule, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ClubContextService } from '../clubs/club-context.service';
import { BilletterieService } from '../billetterie/billetterie.service';
import { TicketingSnapshot } from '../billetterie/billetterie.model';

@Component({ selector: 'stadium-dashboard', standalone: true, imports: [CommonModule, RouterLink, DatePipe], templateUrl: './dashboard.component.html', styleUrl: './dashboard.component.css' })
export class DashboardComponent implements OnInit {
  readonly club = inject(ClubContextService); private readonly ticketing = inject(BilletterieService);
  readonly snapshot = signal<TicketingSnapshot | null>(null); readonly loading = signal(true); readonly error = signal('');
  async ngOnInit(): Promise<void> { await this.refresh(); }
  async refresh(): Promise<void> { this.loading.set(true); this.error.set(''); try { this.snapshot.set(await this.ticketing.snapshot()); } catch (e) { this.error.set(e instanceof Error ? e.message : 'Chargement impossible.'); } finally { this.loading.set(false); } }
  get revenue(): number {
    return this.snapshot()?.events.reduce(
      (sum, event) => sum + event.zones.reduce(
        (zoneSum, zone) => zoneSum + Number(zone.revenueCents ?? zone.emitted * zone.prixCents),
        0,
      ),
      0,
    ) ?? 0;
  }
  get scanned(): number { return this.snapshot()?.events.reduce((sum, event) => sum + event.scanned, 0) ?? 0; }
}
