export interface TicketingStadium {
  $id: string;
  nom: string;
  adresse?: string;
  actif: boolean;
}
export interface TicketingStand {
  $id: string;
  stadeId: string;
  nom: string;
  capacite: number;
  couleur?: string;
  actif: boolean;
}
export interface TicketingMatch {
  $id: string;
  label: string;
  adversaire?: string;
  dateDebut: string;
  lieu?: string;
}
export interface TicketingZone {
  $id: string;
  evenementId: string;
  tribuneId: string;
  nomTribune: string;
  couleur?: string;
  capacite: number;
  prixCents: number;
  ouverte: boolean;
  emitted: number;
  scanned: number;
  remaining: number;
  invitations?: number;
  placesPayantes?: number;
  invitationsPartenaires?: number;
  licenciesClub?: number;
  moins16?: number;
  revenueCents?: number;
  especesCents?: number;
  carteBancaireCents?: number;
}
export interface TicketingEvent {
  $id: string;
  matchId: string;
  stadeId: string;
  titre: string;
  dateMatch: string;
  statut: 'ouverte' | 'cloturee';
  choixTribune?: boolean;
  tarifPlacementLibreCents?: number;
  licencieClubActif?: boolean;
  tarifLicencieCents?: number;
  moins16Actif?: boolean;
  tarifMoins16Cents?: number;
  adversaire?: string;
  domicileExterieur?: string;
  zones: TicketingZone[];
  emitted: number;
  scanned: number;
  invitations?: number;
  placesPayantes?: number;
  invitationsPartenaires?: number;
  licenciesClub?: number;
  moins16?: number;
  especesCents?: number;
  carteBancaireCents?: number;
  remaining: number;
}
export interface TicketingTicket {
  $id: string;
  evenementId: string;
  tribuneId: string;
  reference: string;
  token: string;
  beneficiaireNom?: string;
  beneficiaireEmail?: string;
  typeBillet?: 'payant' | 'invitation' | 'invitation_partenaire' | 'licencie_club' | 'moins_16';
  modeReglement?: 'especes' | 'cb' | null;
  prixCents: number;
  statut: 'emis' | 'scanne' | 'annule';
  createdAt: string;
  envoyeAt?: string | null;
  scanneAt?: string;
  evenement?: Pick<
    TicketingEvent,
    '$id' | 'titre' | 'dateMatch' | 'adversaire' | 'domicileExterieur' | 'choixTribune'
  > | null;
  tribune?: Pick<TicketingZone, '$id' | 'nomTribune' | 'couleur'> | null;
}
export interface TicketingSnapshot {
  canManage: boolean;
  stadiums: TicketingStadium[];
  stands: TicketingStand[];
  events: TicketingEvent[];
  tickets: TicketingTicket[];
  matches: TicketingMatch[];
}
