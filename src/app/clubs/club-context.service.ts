import { Injectable, computed, signal } from '@angular/core';
import { ExecutionMethod, Models, Query } from 'appwrite';
import { functions, teams } from '../core/appwrite';
import { environment } from '../../environments/environment';

export interface UserClub {
  team: Models.Team<any>;
  membershipId: string;
  roles: string[];
}

@Injectable({ providedIn: 'root' })
export class ClubContextService {
  private readonly storageKey = '11stadium.activeClubId';
  private readonly clubsState = signal<UserClub[]>([]);
  private readonly activeState = signal<UserClub | null>(null);
  private readonly loadingState = signal(false);
  private loadedUserId: string | null = null;

  readonly clubs = this.clubsState.asReadonly();
  readonly activeClub = this.activeState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly activeClubId = computed(() => this.activeState()?.team.$id ?? null);
  readonly activeRoles = computed(() => this.activeState()?.roles ?? []);
  readonly ticketingEnabled = computed(() => {
    const prefs = this.activeState()?.team.prefs as Record<string, unknown> | undefined;
    const raw = prefs?.['onzedeskConfigV1'];
    try {
      const config = typeof raw === 'string' ? JSON.parse(raw) as Record<string, unknown> : raw as Record<string, unknown> | undefined;
      return config?.['ticketingEnabled'] === true;
    } catch { return false; }
  });

  async loadForUser(userId: string): Promise<void> {
    if (this.loadedUserId === userId) return;
    this.loadingState.set(true);
    try {
      const result = await teams.list({ queries: [Query.limit(100)] });
      const memberships: Array<UserClub | null> = await Promise.all(result.teams.map(async team => {
        try {
          const list = await teams.listMemberships({ teamId: team.$id, queries: [Query.equal('userId', [userId]), Query.limit(1)] });
          const membership = list.memberships[0];
          return membership ? { team: team as Models.Team<any>, membershipId: membership.$id, roles: membership.roles } : null;
        } catch { return null; }
      }));
      let clubs: UserClub[] = memberships.filter((club): club is UserClub => club !== null);
      if (!clubs.length) clubs = await this.resolveClubs();
      this.clubsState.set(clubs.filter(club => this.isTicketingClub(club)));
      this.restoreSelection();
      this.loadedUserId = userId;
    } finally { this.loadingState.set(false); }
  }

  selectClub(teamId: string): void {
    const club = this.clubsState().find(item => item.team.$id === teamId);
    if (!club) throw new Error('Ce club n’est pas disponible dans 11Stadium.');
    this.activeState.set(club);
    localStorage.setItem(this.storageKey, teamId);
  }

  clear(): void {
    this.loadedUserId = null;
    this.clubsState.set([]);
    this.activeState.set(null);
    localStorage.removeItem(this.storageKey);
  }

  private isTicketingClub(club: UserClub): boolean {
    const prefs = club.team.prefs as Record<string, unknown> | undefined;
    const raw = prefs?.['onzedeskConfigV1'];
    try {
      const config = typeof raw === 'string' ? JSON.parse(raw) as Record<string, unknown> : raw as Record<string, unknown> | undefined;
      return config?.['ticketingEnabled'] === true;
    } catch { return false; }
  }

  private restoreSelection(): void {
    const clubs = this.clubsState();
    const saved = localStorage.getItem(this.storageKey);
    const selected = clubs.find(club => club.team.$id === saved) ?? clubs[0] ?? null;
    this.activeState.set(selected);
    if (selected) localStorage.setItem(this.storageKey, selected.team.$id);
  }

  private async resolveClubs(): Promise<UserClub[]> {
    try {
      const execution = await functions.createExecution({
        functionId: environment.appwriteAdminCreateUserFunctionId,
        body: JSON.stringify({ action: 'auth:resolve-clubs' }), async: false,
        method: ExecutionMethod.POST, headers: { 'content-type': 'application/json' },
      });
      const response = JSON.parse(execution.responseBody || '{}') as { success?: boolean; data?: UserClub[] };
      return response.success && Array.isArray(response.data) ? response.data : [];
    } catch { return []; }
  }
}
