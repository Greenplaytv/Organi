import type { Timestamp } from 'firebase/firestore';

export type CampaignStatus = 'active' | 'archived';
export type TicketStatus = 'pending' | 'paid';
export type SlotStatus = 'available' | 'pending' | 'paid';

export type HistoryAction =
  | 'reserve'
  | 'pay'
  | 'pending'
  | 'rename'
  | 'release'
  | 'batch_pay'
  | 'campaign_create'
  | 'campaign_update'
  | 'campaign_end';

export interface Campaign {
  id: string;
  prizeName: string;
  prizeDescription: string;
  prizeImageUrl: string;
  ticketPrice: number;
  drawDate: string;
  totalNumbers: number;
  pixKey: string;
  pixHolderName: string;
  status: CampaignStatus;
  ownerId: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface CampaignInput {
  prizeName: string;
  prizeDescription: string;
  prizeImageUrl: string;
  ticketPrice: number;
  drawDate: string;
  totalNumbers: number;
  pixKey: string;
  pixHolderName: string;
}

export interface Ticket {
  id: string;
  numberLabel: string;
  numberOrder: number;
  participantName: string;
  status: TicketStatus;
  amount: number;
  ownerId: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface NumberSlot {
  numberLabel: string;
  numberOrder: number;
  status: SlotStatus;
  ticket: Ticket | null;
}

export interface HistoryEntry {
  id: string;
  action: HistoryAction;
  description: string;
  participantName: string;
  numbersSummary: string;
  numbersCount: number;
  amount: number;
  adminUser: string;
  ownerId: string;
  createdAt: Timestamp | null;
}

export interface ParticipantSummary {
  key: string;
  name: string;
  tickets: Ticket[];
  paidCount: number;
  pendingCount: number;
  paidAmount: number;
  pendingAmount: number;
  totalAmount: number;
}

export interface DashboardStats {
  totalNumbers: number;
  paidCount: number;
  pendingCount: number;
  availableCount: number;
  paidTotal: number;
  pendingTotal: number;
  expectedTotal: number;
  occupancyPercent: number;
}

export interface AdminSession {
  token: string;
  username: string;
  expiresAt: number;
}

export type AppTab = 'painel' | 'cartela' | 'participantes' | 'historico' | 'rifa';
