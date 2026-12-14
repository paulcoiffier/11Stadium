import { Injectable, signal } from '@angular/core';
import { Models, Query } from 'appwrite';
import { environment } from '../../environments/environment';
import { storage, tablesDB } from '../core/appwrite';

@Injectable({ providedIn: 'root' })
export class ClubBrandService {
  private readonly logoState = signal('');
  readonly logo = this.logoState.asReadonly();

  async load(teamId: string | null): Promise<void> {
    if (!teamId) { this.logoState.set(''); return; }
    try {
      const response = await tablesDB.listRows<Models.Row & { logoFileId?: string | null }>({
        databaseId: environment.appwriteDatabaseId,
        tableId: environment.appwriteClubsTableId,
        queries: [Query.equal('teamId', [teamId]), Query.limit(1)],
      });
      const fileId = response.rows[0]?.logoFileId;
      this.logoState.set(fileId ? storage.getFileView({
        bucketId: environment.appwriteClubLogosBucketId,
        fileId,
      }).toString() : '');
    } catch {
      this.logoState.set('');
    }
  }
}
