import { Injectable, inject } from '@angular/core';
import { ExecutionMethod } from 'appwrite';
import { environment } from '../../environments/environment';
import { functions } from '../core/appwrite';
import { ClubContextService } from '../clubs/club-context.service';
import { TicketingEvent, TicketingSnapshot, TicketingStadium, TicketingStand, TicketingTicket, TicketingZone } from './billetterie.model';

interface FunctionResponse<T> { success?: boolean; message?: string; data?: T; }
@Injectable({ providedIn: 'root' })
export class BilletterieService {
  private readonly context = inject(ClubContextService);
  async snapshot(): Promise<TicketingSnapshot> { return this.execute<TicketingSnapshot>('ticketing:snapshot'); }
  stadium(payload: { stadeId?: string; nom: string; adresse?: string; actif?: boolean }): Promise<TicketingStadium> { return this.execute('ticketing:stadium-save', payload); }
  stand(payload: { tribuneId?: string; stadeId: string; nom: string; capacite: number; couleur?: string; actif?: boolean }): Promise<TicketingStand> { return this.execute('ticketing:stand-save', payload); }
  deleteStand(tribuneId: string): Promise<{ deleted: boolean }> { return this.execute('ticketing:stand-delete', { tribuneId }); }
  event(payload: { evenementId?: string; matchId: string; stadeId: string; titre?: string; dateMatch?: string; statut?: string; choixTribune?: boolean; tarifPlacementLibreCents?: number; licencieClubActif?: boolean; tarifLicencieCents?: number; moins16Actif?: boolean; tarifMoins16Cents?: number }): Promise<TicketingEvent> { return this.execute('ticketing:event-save', payload); }
  zone(payload: { evenementId: string; tribuneId: string; capacite: number; prixCents: number; ouverte?: boolean }): Promise<TicketingZone> { return this.execute('ticketing:event-stand-save', payload); }
  issue(payload: { evenementId: string; tribuneId: string; quantite: number; beneficiaireNom?: string; beneficiaireEmail?: string; typeBillet: 'payant' | 'invitation' | 'invitation_partenaire' | 'licencie_club' | 'moins_16'; modeReglement?: 'especes' | 'cb' }): Promise<TicketingTicket[]> { return this.execute('ticketing:issue', payload); }
  cancelUnscanned(evenementId: string): Promise<{ cancelled: number }> { return this.execute('ticketing:cancel-unscanned', { evenementId }); }
  scan(token: string): Promise<TicketingTicket> { return this.execute('ticketing:scan', { token }); }
  async sendTicketEmail(ticketIds: string | string[], pdfMode: 'grouped' | 'individual' = 'grouped'): Promise<void> {
    const clubId = this.context.activeClubId(); if (!clubId) throw new Error('Aucun club actif n’est sélectionné.');
    const ticketIdList = Array.isArray(ticketIds) ? ticketIds : [ticketIds];
    const execution = await functions.createExecution({ functionId: 'finance-api', body: JSON.stringify({ action: 'sendTicketEmail', clubId, payload: { ticketIds: ticketIdList, generatePdf: true, pdfMode } }), async: false, method: ExecutionMethod.POST, headers: { 'content-type': 'application/json' } });
    let response: { ok?: boolean; message?: string }; try { response = JSON.parse(execution.responseBody || '{}') as { ok?: boolean; message?: string }; } catch { throw new Error('Réponse invalide du serveur OnzeDesk.'); }
    if (execution.status === 'failed' || execution.responseStatusCode >= 400 || response.ok !== true) throw new Error(response.message || 'L’envoi de l’e-mail est impossible.');
  }
  private async execute<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
    const clubId = this.context.activeClubId();
    if (!clubId) throw new Error('Aucun club actif n’est sélectionné.');
    const execution = await functions.createExecution({ functionId: environment.appwriteAdminCreateUserFunctionId, body: JSON.stringify({ action, clubId, ...payload }), async: false, method: ExecutionMethod.POST, headers: { 'content-type': 'application/json' } });
    let response: FunctionResponse<T>;
    try { response = JSON.parse(execution.responseBody || '{}') as FunctionResponse<T>; }
    catch { throw new Error('Réponse invalide du serveur OnzeDesk.'); }
    if (execution.status === 'failed' || execution.responseStatusCode >= 400 || response.success !== true) throw new Error(response.message || 'Cette opération est momentanément impossible.');
    return response.data as T;
  }
}
