import { CommonModule, DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { ClubContextService } from '../clubs/club-context.service';
import { BilletterieService } from './billetterie.service';
import {
  TicketingEvent,
  TicketingMatch,
  TicketingSnapshot,
  TicketingStand,
  TicketingTicket,
  TicketingZone,
} from './billetterie.model';

@Component({
  selector: 'app-billetterie',
  standalone: true,
  imports: [CommonModule, FormsModule, DatePipe],
  templateUrl: './billetterie.component.html',
  styleUrl: './billetterie.component.css',
})
export class BilletterieComponent implements OnInit {
  private readonly service = inject(BilletterieService);
  private readonly clubContext = inject(ClubContextService);
  private readonly router = inject(Router);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly success = signal('');
  readonly statusChangeEvent = signal<TicketingEvent | null>(null);
  readonly cancelUnscannedEvent = signal<TicketingEvent | null>(null);
  readonly standToDelete = signal<TicketingStand | null>(null);
  readonly paymentConfirmationOpen = signal(false);
  readonly snapshot = signal<TicketingSnapshot | null>(null);
  readonly standColors = [
    { value: '#3157DC', label: 'Bleu' },
    { value: '#16A34A', label: 'Vert' },
    { value: '#E11D48', label: 'Rouge' },
    { value: '#EA580C', label: 'Orange' },
    { value: '#7C3AED', label: 'Violet' },
    { value: '#0891B2', label: 'Cyan' },
  ];
  tab: 'overview' | 'stadium' | 'match' | 'stats' | 'tickets' = 'overview';
  stadiumForm = { nom: '', adresse: '' };
  standForm = { tribuneId: '', stadeId: '', nom: '', capacite: 0, couleur: '#3157dc' };
  eventForm = {
    evenementId: '', matchId: '', stadeId: '', choixTribune: true,
    tarifPlacementLibreEuros: 0,
    licencieClubActif: true, tarifLicencieEuros: 0,
    moins16Actif: true, tarifMoins16Euros: 0,
  };
  zoneForm = { evenementId: '', tribuneId: '', capacite: 0, prixEuros: 0 };
  issueForm = {
    evenementId: '',
    tribuneId: '',
    quantite: 1,
    beneficiaireNom: '',
    beneficiaireEmail: '',
    typeBillet: 'payant' as 'payant' | 'invitation' | 'invitation_partenaire' | 'licencie_club' | 'moins_16',
    emailPdfMode: 'grouped' as 'grouped' | 'individual',
  };
  statsEventId = '';
  paymentMethod: 'especes' | 'cb' | '' = '';
  async ngOnInit(): Promise<void> {
    await this.refresh();
  }
  openScanner(): void {
    void this.router.navigate(['/billetterie/scanner']);
  }
  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.snapshot.set(await this.service.snapshot());
    } catch (e) {
      this.error.set(this.message(e));
    } finally {
      this.loading.set(false);
    }
  }
  async saveStadium(): Promise<void> {
    if (!this.stadiumForm.nom.trim()) return;
    await this.run(async () => {
      await this.service.stadium(this.stadiumForm);
      this.stadiumForm = { nom: '', adresse: '' };
      this.success.set(
        'Stade enregistré. Ajoutez maintenant ses tribunes ou zones.',
      );
    });
  }
  async saveStand(): Promise<void> {
    if (
      !this.standForm.stadeId ||
      !this.standForm.nom.trim() ||
      this.standForm.capacite < 1
    )
      return;
    const editing = Boolean(this.standForm.tribuneId);
    await this.run(async () => {
      await this.service.stand(this.standForm);
      this.standForm = {
        tribuneId: '',
        stadeId: this.standForm.stadeId,
        nom: '',
        capacite: 0,
        couleur: '#3157dc',
      };
      this.success.set(editing ? 'Tribune mise à jour.' : 'Tribune enregistrée.');
    });
  }
  editStand(stand: TicketingStand): void {
    this.standForm = { tribuneId: stand.$id, stadeId: stand.stadeId, nom: stand.nom, capacite: stand.capacite, couleur: stand.couleur || '#3157dc' };
  }
  cancelStandEdition(): void {
    this.standForm = { tribuneId: '', stadeId: this.standForm.stadeId, nom: '', capacite: 0, couleur: '#3157dc' };
  }
  requestStandDeletion(stand: TicketingStand): void { this.standToDelete.set(stand); }
  cancelStandDeletion(): void { this.standToDelete.set(null); }
  async confirmStandDeletion(): Promise<void> {
    const stand = this.standToDelete();
    if (!stand) return;
    await this.run(async () => {
      await this.service.deleteStand(stand.$id);
      if (this.standForm.tribuneId === stand.$id) this.cancelStandEdition();
      this.standToDelete.set(null);
      this.success.set('Tribune supprimée.');
    });
  }
  async saveEvent(): Promise<void> {
    if (!this.eventForm.matchId || !this.eventForm.stadeId) return;
    await this.run(async () => {
      const existingEvent = this.ticketingEventForSelectedMatch();
      const event = await this.service.event({
        evenementId: this.eventForm.evenementId,
        matchId: this.eventForm.matchId,
        stadeId: this.eventForm.stadeId,
        choixTribune: this.eventForm.choixTribune,
        tarifPlacementLibreCents: Math.round(this.eventForm.tarifPlacementLibreEuros * 100),
        licencieClubActif: this.eventForm.licencieClubActif,
        tarifLicencieCents: Math.round(this.eventForm.tarifLicencieEuros * 100),
        moins16Actif: this.eventForm.moins16Actif,
        tarifMoins16Cents: Math.round(this.eventForm.tarifMoins16Euros * 100),
        // Updating the stadium or access mode must not reopen a ticketing
        // that was explicitly closed by the manager.
        statut: existingEvent?.statut ?? 'ouverte',
      });
      this.eventForm.evenementId = event.$id;
      this.zoneForm = {
        evenementId: event.$id,
        tribuneId: '',
        capacite: 0,
        prixEuros: 0,
      };
      this.success.set(
        'Billetterie du match créée. Définissez maintenant les tribunes ouvertes.',
      );
    });
  }
  requestStatusChange(event: TicketingEvent): void {
    this.statusChangeEvent.set(event);
  }
  cancelStatusChange(): void {
    this.statusChangeEvent.set(null);
  }
  requestCancelUnscanned(event: TicketingEvent): void {
    this.cancelUnscannedEvent.set(event);
  }
  cancelUnscannedCancellation(): void {
    this.cancelUnscannedEvent.set(null);
  }
  async confirmCancelUnscanned(): Promise<void> {
    const event = this.cancelUnscannedEvent();
    if (!event) return;
    await this.run(async () => {
      const result = await this.service.cancelUnscanned(event.$id);
      this.cancelUnscannedEvent.set(null);
      this.success.set(
        `${result.cancelled} billet${result.cancelled > 1 ? 's' : ''} non scanné${result.cancelled > 1 ? 's' : ''} retiré${result.cancelled > 1 ? 's' : ''} des statistiques.`,
      );
    });
  }
  async confirmStatusChange(): Promise<void> {
    const event = this.statusChangeEvent();
    if (!event) return;
    const nextStatus = event.statut === 'ouverte' ? 'cloturee' : 'ouverte';
    await this.run(async () => {
      await this.service.event({
        evenementId: event.$id,
        matchId: event.matchId,
        stadeId: event.stadeId,
        statut: nextStatus,
        choixTribune: event.choixTribune !== false,
        tarifPlacementLibreCents: Number(event.tarifPlacementLibreCents || 0),
        licencieClubActif: event.licencieClubActif !== false,
        tarifLicencieCents: Number(event.tarifLicencieCents || 0),
        moins16Actif: event.moins16Actif !== false,
        tarifMoins16Cents: Number(event.tarifMoins16Cents || 0),
      });
      this.statusChangeEvent.set(null);
      this.success.set(
        nextStatus === 'cloturee'
          ? 'Billetterie clôturée : aucune nouvelle émission de billet n’est possible.'
          : 'Billetterie rouverte : vous pouvez de nouveau émettre des billets.',
      );
    });
  }
  async saveZone(): Promise<void> {
    if (
      !this.zoneForm.evenementId ||
      !this.zoneForm.tribuneId ||
      this.zoneForm.capacite < 1
    )
      return;
    await this.run(async () => {
      await this.service.zone({
        evenementId: this.zoneForm.evenementId,
        tribuneId: this.zoneForm.tribuneId,
        capacite: this.zoneForm.capacite,
        prixCents: Math.round(this.zoneForm.prixEuros * 100),
      });
      this.zoneForm = {
        evenementId: this.zoneForm.evenementId,
        tribuneId: '',
        capacite: 0,
        prixEuros: 0,
      };
      this.success.set(
        'Tribune ouverte pour ce match. Elle reste affichée dans la configuration du match.',
      );
    });
  }
  async issue(): Promise<void> {
    const blockingReason = this.issueBlockReason();
    if (blockingReason) {
      this.error.set(blockingReason);
      return;
    }
    if (this.issueForm.typeBillet === 'payant') {
      this.paymentMethod = '';
      this.paymentConfirmationOpen.set(true);
      return;
    }
    await this.completeIssue();
  }
  cancelPaymentConfirmation(): void {
    this.paymentMethod = '';
    this.paymentConfirmationOpen.set(false);
  }
  async confirmPaymentConfirmation(): Promise<void> {
    if (!this.paymentMethod) return;
    this.paymentConfirmationOpen.set(false);
    await this.completeIssue();
  }
  private async completeIssue(): Promise<void> {
    const recipient = this.issueForm.beneficiaireEmail.trim();
    // Open the window while the click is still a user gesture. Otherwise macOS
    // browsers may block it after the ticket generation request completes.
    const printWindow = recipient ? null : this.openPrintWindow();
    await this.run(async () => {
      const tickets = await this.service.issue({
        ...this.issueForm,
        modeReglement:
          this.issueForm.typeBillet === 'payant'
            ? this.paymentMethod as 'especes' | 'cb'
            : undefined,
      });
      if (recipient) {
        await this.sendTicketsByEmail(tickets);
      } else {
        await this.printTickets(tickets, printWindow);
      }
      this.success.set(
        recipient
          ? `${tickets.length} billet${tickets.length > 1 ? 's' : ''} envoyé${tickets.length > 1 ? 's' : ''} à ${recipient}.`
          : `${tickets.length} billet${tickets.length > 1 ? 's' : ''} créé${tickets.length > 1 ? 's' : ''}.`,
      );
    });
  }
  eventForZone(): TicketingEvent | undefined {
    return this.snapshot()?.events.find(
      (event) => event.$id === this.zoneForm.evenementId,
    );
  }
  openEvents(): TicketingEvent[] {
    return (this.snapshot()?.events ?? []).filter(
      (event) => event.statut === 'ouverte',
    );
  }
  openedZonesForSelectedEvent() {
    return this.eventForZone()?.zones.filter((zone) => zone.ouverte) ?? [];
  }
  openedZonesForMatch(event: TicketingEvent) {
    return event.zones.filter((zone) => zone.ouverte);
  }
  eventCapacity(event: TicketingEvent): number {
    return this.openedZonesForMatch(event).reduce(
      (total, zone) => total + Number(zone.capacite || 0),
      0,
    );
  }
  eventUnscanned(event: TicketingEvent): number {
    return Math.max(0, event.emitted - event.scanned);
  }
  percentage(value: number, total: number): number {
    if (!total) return 0;
    return Math.min(100, Math.round((value / total) * 100));
  }
  zoneRevenueCents(zone: TicketingZone): number {
    return zone.revenueCents ?? zone.emitted * Number(zone.prixCents || 0);
  }
  eventRevenueCents(event: TicketingEvent): number {
    return this.openedZonesForMatch(event).reduce(
      (total, zone) => total + this.zoneRevenueCents(zone),
      0,
    );
  }
  eventCashCents(event: TicketingEvent): number {
    return Number(event.especesCents || 0);
  }
  eventCardCents(event: TicketingEvent): number {
    return Number(event.carteBancaireCents || 0);
  }
  eventPotentialRevenueCents(event: TicketingEvent): number {
    if (event.choixTribune === false) {
      return this.eventCapacity(event) * Number(event.tarifPlacementLibreCents || 0);
    }
    return this.openedZonesForMatch(event).reduce(
      (total, zone) => total + zone.capacite * Number(zone.prixCents || 0),
      0,
    );
  }
  async exportStatsPdf(): Promise<void> {
    const event = this.selectedStatsEvent();
    if (!event) return;
    const onzeDeskLogo = await this.pdfAssetDataUrl('/assets/11desk-social-logo.png');
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const clubName = this.clubContext.activeClub()?.team.name || 'OnzeDesk';
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 14;
    const contentWidth = pageWidth - margin * 2;
    const isFreePlacement = event.choixTribune === false;
    const metrics = [
      ['Places ouvertes', String(this.eventCapacity(event))],
      ['Billets délivrés', String(event.emitted)],
      ['Places payantes', String(event.placesPayantes || 0)],
      ['Invitations', String(event.invitations || 0)],
      ['Invitations partenaires', String(event.invitationsPartenaires || 0)],
      ['Licenciés du club', String(event.licenciesClub || 0)],
      ['Moins de 16 ans', String(event.moins16 || 0)],
      ['Règlements espèces', this.money(this.eventCashCents(event))],
      ['Règlements CB', this.money(this.eventCardCents(event))],
      ['Taux de remplissage', `${this.percentage(event.emitted, this.eventCapacity(event))} %`],
      ['Billets scannés', String(event.scanned)],
      ['À contrôler', String(this.eventUnscanned(event))],
      ['Valeur des billets', this.money(this.eventRevenueCents(event))],
    ];

    doc.setFillColor(7, 28, 61);
    doc.rect(0, 0, pageWidth, 26, 'F');
    if (onzeDeskLogo) {
      doc.addImage(onzeDeskLogo, 'PNG', pageWidth - margin - 42, 5, 42, 14);
    }
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(`${clubName} · Rapport billetterie`, margin, 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text('Document généré par 11Suite.com', margin, 19);

    doc.setTextColor(28, 42, 66);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    const titleLines = doc.splitTextToSize(event.titre, contentWidth);
    doc.text(titleLines, margin, 39);
    const titleHeight = titleLines.length * 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const formattedDate = new Date(event.dateMatch).toLocaleString('fr-FR', {
      dateStyle: 'full',
      timeStyle: 'short',
    });
    doc.setTextColor(95, 111, 137);
    doc.text(
      `${formattedDate} · ${isFreePlacement ? 'Placement libre' : 'Choix par tribune'} · ${event.statut === 'cloturee' ? 'Billetterie clôturée' : 'Billetterie ouverte'}`,
      margin,
      45 + titleHeight,
    );

    const cardsTop = 54 + titleHeight;
    const cardWidth = (contentWidth - 9) / 4;
    const cardHeight = 22;
    metrics.forEach(([label, value], index) => {
      const column = index % 4;
      const row = Math.floor(index / 4);
      const x = margin + column * (cardWidth + 3);
      const y = cardsTop + row * (cardHeight + 4);
      doc.setFillColor(247, 249, 253);
      doc.setDrawColor(222, 230, 242);
      doc.roundedRect(x, y, cardWidth, cardHeight, 2, 2, 'FD');
      doc.setTextColor(104, 120, 147);
      doc.setFontSize(7);
      doc.text(label, x + 4, y + 7);
      doc.setTextColor(31, 52, 87);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(value, x + 4, y + 16);
      doc.setFont('helvetica', 'normal');
    });

    const metricRows = Math.ceil(metrics.length / 4);
    let y = cardsTop + metricRows * (cardHeight + 4) + 10;
    if (!isFreePlacement) {
      const zones = this.openedZonesForMatch(event);
      doc.setTextColor(31, 52, 87);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Détail par tribune', margin, y);
      y += 7;
      const columns = [margin, margin + 58, margin + 88, margin + 112, margin + 141, margin + 165, margin + 194, margin + 226];
      doc.setFillColor(238, 244, 255);
      doc.rect(margin, y, contentWidth, 8, 'F');
      doc.setTextColor(79, 99, 133);
      doc.setFontSize(7);
      ['Tribune', 'Ventes', 'Invitations', 'Partenaires', 'Entrées', 'Remplissage', 'Valeur'].forEach((label, index) => doc.text(label, columns[index] + 3, y + 5));
      y += 8;
      zones.forEach((zone, index) => {
        const rowY = y + index * 8;
        doc.setDrawColor(232, 237, 246);
        doc.line(margin, rowY + 8, margin + contentWidth, rowY + 8);
        doc.setTextColor(45, 61, 88);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.text(zone.nomTribune, columns[0] + 3, rowY + 5);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(89, 105, 130);
        doc.setFontSize(7.5);
        [
          `${zone.emitted} / ${zone.capacite}`,
          String(zone.invitations || 0),
          String(zone.invitationsPartenaires || 0),
          `${zone.scanned} / ${zone.emitted}`,
          `${this.percentage(zone.emitted, zone.capacite)} %`,
          this.money(this.zoneRevenueCents(zone)),
        ].forEach((value, valueIndex) => doc.text(value, columns[valueIndex + 1] + 3, rowY + 5));
      });
      y += zones.length * 8 + 8;
      doc.setTextColor(104, 120, 147);
      doc.setFontSize(8);
      doc.text(`Capacité maximale valorisée : ${this.money(this.eventPotentialRevenueCents(event))}`, margin, y);
    }
    doc.save(`rapport-billetterie-${this.pdfFilename(event.titre)}.pdf`);
  }
  private async pdfAssetDataUrl(path: string): Promise<string | null> {
    try {
      const response = await fetch(path);
      if (!response.ok) return null;
      const blob = await response.blob();
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  }
  private pdfFilename(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'match';
  }
  availableStandsForSelectedEvent() {
    const event = this.eventForZone();
    if (!event) return [];
    const configuredStandIds = new Set(
      event.zones.map((zone) => zone.tribuneId),
    );
    return this.standsForStadium(event.stadeId).filter(
      (stand) => !configuredStandIds.has(stand.$id),
    );
  }
  selectedMatch(): TicketingMatch | undefined {
    return this.snapshot()?.matches.find(
      (match) => match.$id === this.eventForm.matchId,
    );
  }
  ticketingEventForSelectedMatch(): TicketingEvent | undefined {
    return this.snapshot()?.events.find(
      (event) => event.matchId === this.eventForm.matchId,
    );
  }
  onMatchSelected(matchId: string): void {
    const match = this.snapshot()?.matches.find((item) => item.$id === matchId);
    const stadiums = this.snapshot()?.stadiums ?? [];
    if (!match) {
      this.eventForm = {
        evenementId: '', matchId: '', stadeId: '', choixTribune: true,
        tarifPlacementLibreEuros: 0,
        licencieClubActif: true, tarifLicencieEuros: 0,
        moins16Actif: true, tarifMoins16Euros: 0,
      };
      return;
    }
    const existingEvent = this.snapshot()?.events.find(
      (event) => event.matchId === matchId,
    );
    const venue = this.normalized(match.lieu || '');
    const matchingStadium = stadiums.find(
      (stadium) => this.normalized(stadium.nom) === venue,
    );
    const evenementId = existingEvent?.$id || '';
    this.eventForm = {
      evenementId,
      matchId,
      stadeId:
        existingEvent?.stadeId ||
        matchingStadium?.$id ||
        (stadiums.length === 1 ? stadiums[0].$id : ''),
      choixTribune: existingEvent?.choixTribune !== false,
      tarifPlacementLibreEuros: Number(existingEvent?.tarifPlacementLibreCents || 0) / 100,
      licencieClubActif: existingEvent?.licencieClubActif !== false,
      tarifLicencieEuros: Number(existingEvent?.tarifLicencieCents || 0) / 100,
      moins16Actif: existingEvent?.moins16Actif !== false,
      tarifMoins16Euros: Number(existingEvent?.tarifMoins16Cents || 0) / 100,
    };
    this.zoneForm = { evenementId, tribuneId: '', capacite: 0, prixEuros: 0 };
  }
  eventsForZone(): TicketingEvent[] {
    return this.snapshot()?.events ?? [];
  }
  standsForStadium(stadiumId: string) {
    return (this.snapshot()?.stands ?? []).filter(
      (item) => item.stadeId === stadiumId && item.actif,
    );
  }
  standsForSelectedStadium() {
    return this.standForm.stadeId
      ? this.standsForStadium(this.standForm.stadeId)
      : [];
  }
  selectedIssueEvent(): TicketingEvent | undefined {
    return this.snapshot()?.events.find(
      (item) => item.$id === this.issueForm.evenementId,
    );
  }
  selectedStatsEvent(): TicketingEvent | undefined {
    return this.snapshot()?.events.find(
      (event) => event.$id === this.statsEventId,
    );
  }
  selectedIssueZones() {
    return (
      this.selectedIssueEvent()?.zones.filter(
        (item) => item.ouverte && item.remaining > 0,
      ) ?? []
    );
  }
  issueTicketTypePrice(type: string): string {
    const event = this.selectedIssueEvent();
    if (!event || type === 'invitation' || type === 'invitation_partenaire') {
      return this.money(0);
    }
    if (type === 'licencie_club') {
      return this.money(Number(event.tarifLicencieCents || 0));
    }
    if (type === 'moins_16') {
      return this.money(Number(event.tarifMoins16Cents || 0));
    }
    if (event.choixTribune === false) {
      return this.money(Number(event.tarifPlacementLibreCents || 0));
    }
    const zone = this.selectedIssueZones().find(
      (item) => item.$id === this.issueForm.tribuneId,
    );
    return zone ? this.money(Number(zone.prixCents || 0)) : 'Choisissez une tribune';
  }
  onIssueEventSelected(): void {
    const availableZones = this.selectedIssueZones();
    this.issueForm.tribuneId =
      availableZones.length === 1 ? availableZones[0].$id : '';
    const event = this.selectedIssueEvent();
    if (
      (this.issueForm.typeBillet === 'licencie_club' && event?.licencieClubActif === false) ||
      (this.issueForm.typeBillet === 'moins_16' && event?.moins16Actif === false)
    ) {
      this.issueForm.typeBillet = 'payant';
    }
  }
  selectedIssueTickets(): TicketingTicket[] {
    if (!this.issueForm.evenementId) return [];
    return (this.snapshot()?.tickets ?? [])
      .filter((ticket) => ticket.evenementId === this.issueForm.evenementId)
      .sort(
        (first, second) =>
          new Date(second.createdAt).getTime() -
          new Date(first.createdAt).getTime(),
      )
      .slice(0, 10);
  }
  pendingTicketEmailGroups(): Array<{ email: string; count: number }> {
    const groups = new Map<string, number>();
    for (const ticket of this.pendingTicketsForRecipient()) {
      const email = ticket.beneficiaireEmail?.trim().toLowerCase();
      if (!email) continue;
      groups.set(email, (groups.get(email) ?? 0) + 1);
    }
    return [...groups.entries()].map(([email, count]) => ({ email, count }));
  }
  async resendTicketsFor(email: string): Promise<void> {
    const tickets = this.pendingTicketsForRecipient(email);
    if (!tickets.length) return;
    await this.run(async () => {
      await this.sendTicketsByEmail(tickets);
      this.success.set(
        `${tickets.length} billet${tickets.length > 1 ? 's' : ''} envoyé${tickets.length > 1 ? 's' : ''} à ${email}.`,
      );
    });
  }
  private pendingTicketsForRecipient(email?: string): TicketingTicket[] {
    if (!this.issueForm.evenementId) return [];
    const normalizedEmail = email?.trim().toLowerCase();
    return (this.snapshot()?.tickets ?? []).filter((ticket) => {
      const ticketEmail = ticket.beneficiaireEmail?.trim().toLowerCase();
      return (
        ticket.evenementId === this.issueForm.evenementId &&
        !!ticketEmail &&
        !ticket.envoyeAt &&
        (!normalizedEmail || ticketEmail === normalizedEmail)
      );
    });
  }
  canIssueTickets(): boolean {
    return !this.issueBlockReason();
  }
  issueBlockReason(): string {
    const event = this.selectedIssueEvent();
    if (!event) return 'Sélectionnez une billetterie.';
    if (this.issueForm.typeBillet === 'licencie_club' && event.licencieClubActif === false)
      return 'Le tarif licencié du club n’est pas activé pour ce match.';
    if (this.issueForm.typeBillet === 'moins_16' && event.moins16Actif === false)
      return 'Le tarif moins de 16 ans n’est pas activé pour ce match.';
    if (!Number.isInteger(Number(this.issueForm.quantite)) || this.issueForm.quantite < 1)
      return 'La quantité doit être d’au moins un billet.';
    if (event.choixTribune === false)
      return event.remaining >= this.issueForm.quantite
        ? ''
        : 'Il ne reste pas assez de places disponibles pour ce match.';
    const zone = this.selectedIssueZones().find(
      (item) => item.$id === this.issueForm.tribuneId,
    );
    if (!zone) return 'Choisissez une tribune avant de créer les billets.';
    return zone.remaining >= this.issueForm.quantite
      ? ''
      : `Il reste ${zone.remaining} place${zone.remaining > 1 ? 's' : ''} dans cette tribune.`;
  }
  ticketCount(event: TicketingEvent): number {
    return event.emitted;
  }
  scannedTotal(): number {
    return (this.snapshot()?.events ?? []).reduce(
      (total, event) => total + event.scanned,
      0,
    );
  }
  remainingTotal(): number {
    return (this.snapshot()?.events ?? []).reduce(
      (total, event) => total + event.remaining,
      0,
    );
  }
  stadiumName(stadiumId: string): string {
    return (
      this.snapshot()?.stadiums.find((item) => item.$id === stadiumId)?.nom ??
      'Stade'
    );
  }
  money(cents: number): string {
    return new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: 'EUR',
    }).format(cents / 100);
  }
  async printTicket(ticket: TicketingTicket): Promise<void> {
    await this.printTickets([ticket]);
  }
  async sendTicket(ticket: TicketingTicket): Promise<void> {
    if (!ticket.beneficiaireEmail) {
      this.error.set(
        'Renseignez une adresse e-mail lors de la création du billet.',
      );
      return;
    }
    await this.run(async () => {
      await this.service.sendTicketEmail(
        ticket.$id,
      );
      this.success.set(`Billet envoyé à ${ticket.beneficiaireEmail}.`);
    });
  }
  private async sendTicketsByEmail(tickets: TicketingTicket[]): Promise<void> {
    const ticketIds = tickets.map((ticket) => ticket.$id);
    await this.service.sendTicketEmail(
      ticketIds,
      this.issueForm.emailPdfMode,
    );
  }
  async printTickets(
    tickets: TicketingTicket[],
    printWindow: Window | null = this.openPrintWindow(),
  ): Promise<void> {
    if (!tickets.length) return;
    if (!printWindow) {
      const doc = await this.createTicketDocument(tickets);
      doc.save(`billets-${new Date().toISOString().slice(0, 10)}.pdf`);
      this.success.set(
        'La fenêtre d’impression a été bloquée par le navigateur : le PDF a été téléchargé.',
      );
      return;
    }

    const clubName = this.clubContext.activeClub()?.team.name || 'Votre club';
    const ticketsHtml = await Promise.all(
      tickets.map(async (ticket) => {
        const qr = await QRCode.toDataURL(ticket.token, {
          errorCorrectionLevel: 'M',
          margin: 1,
          width: 360,
        });
        const date = ticket.evenement?.dateMatch
          ? new Date(ticket.evenement.dateMatch).toLocaleString('fr-FR', {
              dateStyle: 'medium',
              timeStyle: 'short',
            })
          : '';
        return `<section class="ticket">
          <header>${this.escapeHtml(clubName)} Billetterie</header>
          <h1>${this.escapeHtml(this.ticketFixtureTitle(ticket, clubName))}</h1>
          <p class="date">${this.escapeHtml(date)}</p>
          <p>${this.escapeHtml(this.ticketAccessLabel(ticket))}</p>
          <p>Référence : ${this.escapeHtml(ticket.reference)}</p>
          <p>Type : ${this.escapeHtml(this.ticketTypeWithPrice(ticket))}</p>
          <strong>Billet généré par 11Suite.com</strong>
          <img src="${qr}" alt="QR code du billet ${this.escapeHtml(ticket.reference)}">
          <small>À présenter à l’entrée · billet à usage unique</small>
        </section>`;
      }),
    );
    printWindow.document.open();
    printWindow.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Billets</title><style>
      @page { size: 80mm 100mm; margin: 0; }
      * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      body { margin: 0; color: #172033; font-family: Arial, sans-serif; }
      .ticket { width: 80mm; min-height: 100mm; padding: 3mm 5mm 4mm; break-after: page; page-break-after: always; }
      .ticket:last-child { break-after: auto; page-break-after: auto; }
      header { margin: 0 -5mm 5mm; padding: 4mm 5mm; background: #000 !important; color: #fff !important; font-size: 10pt; font-weight: 700; text-align: center; }
      h1 { margin: 0 0 3mm; font-size: 10pt; line-height: 1.2; }
      p { margin: 0 0 2mm; font-size: 7.5pt; }
      .date { color: #5c6980; }
      strong { display: block; margin-top: 2mm; color: #23324c; font-size: 7pt; text-align: center; }
      img { display: block; width: 28mm; height: 28mm; margin: 3mm auto; }
      small { display: block; color: #5c6980; font-size: 6.5pt; text-align: center; }
    </style></head><body>${ticketsHtml.join('')}</body></html>`);
    printWindow.document.close();
    window.setTimeout(() => {
      if (printWindow.closed) return;
      printWindow.focus();
      printWindow.print();
    }, 250);
  }
  private openPrintWindow(): Window | null {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return null;
    printWindow.document.title = 'Préparation des billets…';
    printWindow.document.body.innerHTML =
      '<main style="font-family:Arial,sans-serif;padding:2rem;color:#1f2d46">Préparation des billets à imprimer…</main>';
    return printWindow;
  }
  private escapeHtml(value: string): string {
    return value.replace(/[&<>'"]/g, (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        "'": '&#39;',
        '"': '&quot;',
      })[character] ?? character,
    );
  }
  private async createTicketDocument(
    tickets: TicketingTicket[],
  ): Promise<jsPDF> {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: [80, 120],
    });
    const clubName = this.clubContext.activeClub()?.team.name || 'Votre club';
    for (const [index, ticket] of tickets.entries()) {
      if (index) doc.addPage([80, 120], 'portrait');
      const qr = await QRCode.toDataURL(ticket.token, {
        errorCorrectionLevel: 'M',
        margin: 1,
        width: 420,
      });
      doc.setFillColor(7, 28, 61);
      doc.rect(0, 0, 80, 23, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(11.5);
      doc.text(`${clubName} Billetterie`, 8, 13, { maxWidth: 64 });
      doc.setTextColor(23, 32, 51);
      doc.setFontSize(11);
      doc.text(this.ticketFixtureTitle(ticket, clubName), 8, 32, {
        maxWidth: 64,
      });
      doc.setFontSize(8);
      doc.setTextColor(92, 105, 128);
      doc.text(
        ticket.evenement?.dateMatch
          ? new Date(ticket.evenement.dateMatch).toLocaleString('fr-FR', {
              dateStyle: 'medium',
              timeStyle: 'short',
            })
          : '',
        8,
        42,
      );
      doc.setTextColor(23, 32, 51);
      doc.setFontSize(9);
      doc.text(this.ticketAccessLabel(ticket), 8, 49);
      doc.text(`Référence : ${ticket.reference}`, 8, 55);
      doc.text(`Type : ${this.ticketTypeWithPrice(ticket)}`, 8, 61);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(35, 50, 76);
      doc.text('Billet généré par 11Suite.com', 40, 66, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.addImage(qr, 'PNG', 24, 70, 32, 32);
      doc.setFontSize(6.5);
      doc.setTextColor(92, 105, 128);
      doc.text('À présenter à l’entrée · billet à usage unique', 40, 108, {
        align: 'center',
      });
    }
    return doc;
  }
  private ticketFixtureTitle(
    ticket: TicketingTicket,
    clubName: string,
  ): string {
    const event = this.snapshot()?.events.find(
      (item) => item.$id === ticket.evenementId,
    );
    const opponent =
      ticket.evenement?.adversaire?.trim() ||
      event?.adversaire?.trim() ||
      this.opponentFromTitle(
        ticket.evenement?.titre || event?.titre || '',
        clubName,
      );
    if (opponent) {
      return (ticket.evenement?.domicileExterieur ||
        event?.domicileExterieur) === 'exterieur'
        ? `${opponent} - ${clubName}`
        : `${clubName} - ${opponent}`;
    }
    const title =
      ticket.evenement?.titre?.trim() || event?.titre?.trim() || clubName;
    return title.replace(/^(onzedesk|11desk)\s*[-–]\s*/i, `${clubName} - `);
  }
  ticketAccessLabel(ticket: TicketingTicket): string {
    if (!this.ticketUsesStandChoice(ticket)) return 'Accès : Placement libre';
    return `Tribune : ${this.ticketStandName(ticket)}`;
  }
  private ticketUsesStandChoice(ticket: TicketingTicket): boolean {
    const event = this.snapshot()?.events.find(
      (item) => item.$id === ticket.evenementId,
    );
    return (ticket.evenement?.choixTribune ?? event?.choixTribune) !== false;
  }
  private ticketStandName(ticket: TicketingTicket): string {
    if (ticket.tribune?.nomTribune) return ticket.tribune.nomTribune;
    const event = this.snapshot()?.events.find(
      (item) => item.$id === ticket.evenementId,
    );
    return (
      event?.zones.find((zone) => zone.$id === ticket.tribuneId)?.nomTribune ??
      'Tribune non renseignée'
    );
  }
  ticketTypeLabel(ticket: TicketingTicket): string {
    if (ticket.typeBillet === 'invitation_partenaire') return 'Invitation partenaire';
    if (ticket.typeBillet === 'licencie_club') return 'Place licencié du club';
    if (ticket.typeBillet === 'moins_16') return 'Place moins de 16 ans';
    return ticket.typeBillet === 'invitation' ? 'Invitation' : 'Place payante';
  }
  ticketTypeWithPrice(ticket: TicketingTicket): string {
    const label = this.ticketTypeLabel(ticket);
    if (!['payant', 'licencie_club', 'moins_16'].includes(ticket.typeBillet || '')) {
      return label;
    }
    const payment = this.ticketPaymentLabel(ticket);
    return `${label} · ${this.money(Number(ticket.prixCents || 0))}${payment ? ` · ${payment}` : ''}`;
  }
  ticketPaymentLabel(ticket: TicketingTicket): string {
    if (ticket.modeReglement === 'especes') return 'Espèces';
    if (ticket.modeReglement === 'cb') return 'Carte bancaire';
    return '';
  }
  issueActionLabel(): string {
    return this.issueForm.beneficiaireEmail.trim()
      ? 'Créer et envoyer les billets'
      : 'Créer et imprimer les billets';
  }
  private opponentFromTitle(title: string, clubName: string): string {
    const [, opponent = ''] = title.split(/\s*[-–]\s*/, 2);
    return /^(onzedesk|11desk|adversaire|as\s*beauvais\s*oise)$/i.test(
      opponent.trim(),
    )
      ? ''
      : opponent.trim();
  }
  private async run(work: () => Promise<void>): Promise<void> {
    this.saving.set(true);
    this.error.set('');
    this.success.set('');
    try {
      await work();
      await this.refresh();
    } catch (e) {
      this.error.set(this.message(e));
    } finally {
      this.saving.set(false);
    }
  }
  private normalized(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('fr')
      .replace(/[^a-z0-9]/g, '');
  }
  private message(error: unknown): string {
    return error instanceof Error ? error.message : 'Une erreur est survenue.';
  }
}
