import { Injectable, computed, inject, signal } from '@angular/core';
import { AppwriteException, Models } from 'appwrite';
import { account } from '../core/appwrite';
import { ClubContextService } from '../clubs/club-context.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly clubs = inject(ClubContextService);
  private readonly userState = signal<Models.User<Models.Preferences> | null>(null);
  private initialized = false;
  readonly currentUser = this.userState.asReadonly();
  readonly isAuthenticated = computed(() => this.userState() !== null);

  async initialize(): Promise<void> {
    if (this.initialized) return;
    try {
      const user = await account.get();
      this.userState.set(user);
      await this.clubs.loadForUser(user.$id);
    } catch { this.userState.set(null); this.clubs.clear(); }
    finally { this.initialized = true; }
  }

  async login(email: string, password: string): Promise<void> {
    try { await account.createEmailPasswordSession({ email: email.trim().toLowerCase(), password }); }
    catch (error) {
      if (!(error instanceof AppwriteException) || error.type !== 'user_session_already_exists') throw error;
    }
    const user = await account.get();
    this.userState.set(user);
    await this.clubs.loadForUser(user.$id);
  }

  async logout(): Promise<void> {
    try { await account.deleteSession({ sessionId: 'current' }); }
    finally { this.userState.set(null); this.clubs.clear(); }
  }
}
