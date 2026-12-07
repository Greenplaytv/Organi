import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  Campaign,
  CampaignInput,
  HistoryAction,
  HistoryEntry,
  NumberSlot,
  Ticket,
  TicketStatus,
} from '../types';
import { formatCurrencyBRL, isValidPrizeImageUrl } from '../utils/raffle';

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Conecte a conta Google administradora para salvar no Firestore.');
  }
  return uid;
}

function validateCampaignInput(input: CampaignInput): CampaignInput {
  const prizeName = input.prizeName.trim().slice(0, 120);
  if (prizeName.length < 2) {
    throw new Error('O nome do prêmio deve ter pelo menos 2 caracteres.');
  }
  const prizeDescription = input.prizeDescription.trim().slice(0, 1000);
  const prizeImageUrl = input.prizeImageUrl.trim();
  if (!isValidPrizeImageUrl(prizeImageUrl)) {
    throw new Error('URL ou imagem do prêmio inválida.');
  }
  const ticketPrice = Number(input.ticketPrice);
  if (!Number.isFinite(ticketPrice) || ticketPrice <= 0 || ticketPrice > 100000) {
    throw new Error('Informe um valor válido por número (maior que R$ 0,00).');
  }
  const totalNumbers = Math.round(Number(input.totalNumbers));
  if (!Number.isInteger(totalNumbers) || totalNumbers < 10 || totalNumbers > 1000) {
    throw new Error('A quantidade de números deve ficar entre 10 e 1000.');
  }
  const drawDate = input.drawDate.trim().slice(0, 20);
  const pixKey = input.pixKey.trim().slice(0, 140);
  const pixHolderName = input.pixHolderName.trim().slice(0, 120);

  return {
    prizeName,
    prizeDescription,
    prizeImageUrl,
    ticketPrice,
    drawDate,
    totalNumbers,
    pixKey,
    pixHolderName,
  };
}

function summarizeNumbers(labels: string[]): string {
  const joined = labels.join(', ');
  if (joined.length <= 580) return joined;
  return `${joined.slice(0, 577)}...`;
}

export function subscribeCampaigns(
  uid: string,
  onData: (campaigns: Campaign[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'campaigns';
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: Campaign[] = snap.docs
        .map((d) => {
          const data = d.data() as Omit<Campaign, 'id'>;
          return { id: d.id, ...data };
        })
        .sort((a, b) => {
          const ta = a.createdAt?.toMillis?.() ?? Date.now();
          const tb = b.createdAt?.toMillis?.() ?? Date.now();
          return tb - ta;
        });
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeTickets(
  campaignId: string,
  uid: string,
  onData: (tickets: Ticket[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `campaigns/${campaignId}/tickets`;
  const q = query(
    collection(db, 'campaigns', campaignId, 'tickets'),
    where('ownerId', '==', uid),
    limit(1000)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: Ticket[] = snap.docs.map((d) => {
        const data = d.data() as Omit<Ticket, 'id'>;
        return { id: d.id, ...data };
      });
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeHistory(
  campaignId: string,
  uid: string,
  onData: (entries: HistoryEntry[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `campaigns/${campaignId}/history`;
  const q = query(
    collection(db, 'campaigns', campaignId, 'history'),
    where('ownerId', '==', uid),
    limit(500)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: HistoryEntry[] = snap.docs
        .map((d) => {
          const data = d.data() as Omit<HistoryEntry, 'id'>;
          return { id: d.id, ...data };
        })
        .sort((a, b) => {
          const ta = a.createdAt?.toMillis?.() ?? Date.now();
          const tb = b.createdAt?.toMillis?.() ?? Date.now();
          return tb - ta;
        });
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

async function appendHistory(
  campaignId: string,
  uid: string,
  adminUser: string,
  payload: {
    action: HistoryAction;
    description: string;
    participantName: string;
    numbersSummary: string;
    numbersCount: number;
    amount: number;
  }
): Promise<void> {
  const path = `campaigns/${campaignId}/history`;
  try {
    await addDoc(collection(db, 'campaigns', campaignId, 'history'), {
      action: payload.action,
      description: payload.description.slice(0, 300),
      participantName: payload.participantName.slice(0, 120),
      numbersSummary: payload.numbersSummary.slice(0, 600),
      numbersCount: payload.numbersCount,
      amount: payload.amount,
      adminUser: adminUser.slice(0, 60),
      ownerId: uid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function createCampaign(
  rawInput: CampaignInput,
  adminUser: string
): Promise<string> {
  const uid = requireUid();
  const input = validateCampaignInput(rawInput);
  const campaignRef = doc(collection(db, 'campaigns'));
  const path = `campaigns/${campaignRef.id}`;

  try {
    await setDoc(campaignRef, {
      ...input,
      status: 'active',
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  await appendHistory(campaignRef.id, uid, adminUser, {
    action: 'campaign_create',
    description: `Campanha iniciada: ${input.prizeName} (${input.totalNumbers} números a ${formatCurrencyBRL(input.ticketPrice)}).`,
    participantName: '',
    numbersSummary: '',
    numbersCount: input.totalNumbers,
    amount: 0,
  });

  return campaignRef.id;
}

export async function updateCampaign(
  campaignId: string,
  rawInput: CampaignInput,
  adminUser: string
): Promise<void> {
  const uid = requireUid();
  const input = validateCampaignInput(rawInput);
  const campaignRef = doc(db, 'campaigns', campaignId);
  const path = `campaigns/${campaignId}`;

  try {
    await updateDoc(campaignRef, {
      ...input,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }

  await appendHistory(campaignId, uid, adminUser, {
    action: 'campaign_update',
    description: `Dados da rifa atualizados: ${input.prizeName} (${formatCurrencyBRL(input.ticketPrice)}/número).`,
    participantName: '',
    numbersSummary: '',
    numbersCount: input.totalNumbers,
    amount: 0,
  });
}

export async function archiveAndStartNewCampaign(
  currentCampaignId: string,
  nextInput: CampaignInput,
  adminUser: string
): Promise<string> {
  const uid = requireUid();
  await appendHistory(currentCampaignId, uid, adminUser, {
    action: 'campaign_end',
    description: 'Campanha encerrada para abertura de nova rifa.',
    participantName: '',
    numbersSummary: '',
    numbersCount: 0,
    amount: 0,
  });

  const currentRef = doc(db, 'campaigns', currentCampaignId);
  try {
    await updateDoc(currentRef, {
      status: 'archived',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `campaigns/${currentCampaignId}`);
  }

  return createCampaign(nextInput, adminUser);
}

export async function saveTicketsForParticipant(params: {
  campaign: Campaign;
  slots: NumberSlot[];
  participantName: string;
  status: TicketStatus;
  adminUser: string;
  actionHint?: HistoryAction;
}): Promise<void> {
  const uid = requireUid();
  const cleanName = params.participantName.trim().slice(0, 120);
  if (!cleanName) {
    throw new Error('Informe o nome do participante.');
  }
  if (params.slots.length === 0) {
    throw new Error('Selecione ao menos um número.');
  }

  const batch = writeBatch(db);
  const price = params.campaign.ticketPrice;
  const labels: string[] = [];

  for (const slot of params.slots) {
    labels.push(slot.numberLabel);
    const ticketRef = doc(
      db,
      'campaigns',
      params.campaign.id,
      'tickets',
      slot.numberLabel
    );
    if (slot.ticket) {
      batch.update(ticketRef, {
        participantName: cleanName,
        status: params.status,
        amount: price,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(ticketRef, {
        numberLabel: slot.numberLabel,
        numberOrder: slot.numberOrder,
        participantName: cleanName,
        status: params.status,
        amount: price,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  const historyRef = doc(collection(db, 'campaigns', params.campaign.id, 'history'));
  const totalAmount = params.slots.length * price;
  const action: HistoryAction =
    params.actionHint || (params.status === 'paid' ? 'pay' : 'reserve');
  const statusVerb =
    params.status === 'paid' ? 'confirmado como pago' : 'marcado como pendente';
  const summary = summarizeNumbers(labels);

  batch.set(historyRef, {
    action,
    description: `${labels.length} número(s) (${summary}) ${statusVerb} para ${cleanName}.`,
    participantName: cleanName,
    numbersSummary: summary,
    numbersCount: labels.length,
    amount: totalAmount,
    adminUser: params.adminUser.slice(0, 60),
    ownerId: uid,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `campaigns/${params.campaign.id}/tickets`);
  }
}

export async function updateExistingTicketsStatus(params: {
  campaign: Campaign;
  tickets: Ticket[];
  nextStatus: TicketStatus;
  adminUser: string;
  isBatchConfirm?: boolean;
}): Promise<void> {
  const uid = requireUid();
  if (params.tickets.length === 0) return;

  const batch = writeBatch(db);
  const labels: string[] = [];
  let totalAmount = 0;

  for (const t of params.tickets) {
    labels.push(t.numberLabel);
    totalAmount += t.amount;
    const ref = doc(db, 'campaigns', params.campaign.id, 'tickets', t.numberLabel);
    batch.update(ref, {
      status: params.nextStatus,
      updatedAt: serverTimestamp(),
    });
  }

  const names = Array.from(new Set(params.tickets.map((t) => t.participantName)));
  const participantDisplay = names.length === 1 ? names[0] : `${names.length} participantes`;
  const summary = summarizeNumbers(labels);
  const action: HistoryAction =
    params.nextStatus === 'paid'
      ? params.isBatchConfirm
        ? 'batch_pay'
        : 'pay'
      : 'pending';

  const historyRef = doc(collection(db, 'campaigns', params.campaign.id, 'history'));
  batch.set(historyRef, {
    action,
    description:
      params.nextStatus === 'paid'
        ? `Pagamento confirmado (${summary}) de ${participantDisplay}.`
        : `Alterado para pendente (${summary}) de ${participantDisplay}.`,
    participantName: participantDisplay.slice(0, 120),
    numbersSummary: summary,
    numbersCount: labels.length,
    amount: totalAmount,
    adminUser: params.adminUser.slice(0, 60),
    ownerId: uid,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `campaigns/${params.campaign.id}/tickets`);
  }
}

export async function renameTicketParticipant(params: {
  campaign: Campaign;
  ticket: Ticket;
  newName: string;
  adminUser: string;
}): Promise<void> {
  const uid = requireUid();
  const cleanName = params.newName.trim().slice(0, 120);
  if (!cleanName) {
    throw new Error('Informe o novo nome do participante.');
  }
  const batch = writeBatch(db);
  const ref = doc(db, 'campaigns', params.campaign.id, 'tickets', params.ticket.numberLabel);
  batch.update(ref, {
    participantName: cleanName,
    updatedAt: serverTimestamp(),
  });

  const historyRef = doc(collection(db, 'campaigns', params.campaign.id, 'history'));
  batch.set(historyRef, {
    action: 'rename',
    description: `Número ${params.ticket.numberLabel} alterado de "${params.ticket.participantName}" para "${cleanName}".`,
    participantName: cleanName,
    numbersSummary: params.ticket.numberLabel,
    numbersCount: 1,
    amount: params.ticket.amount,
    adminUser: params.adminUser.slice(0, 60),
    ownerId: uid,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `campaigns/${params.campaign.id}/tickets/${params.ticket.numberLabel}`);
  }
}

export async function releaseTicketsBatch(params: {
  campaign: Campaign;
  tickets: Ticket[];
  adminUser: string;
}): Promise<void> {
  const uid = requireUid();
  if (params.tickets.length === 0) return;

  const batch = writeBatch(db);
  const labels: string[] = [];
  let totalAmount = 0;

  for (const t of params.tickets) {
    labels.push(t.numberLabel);
    totalAmount += t.amount;
    const ref = doc(db, 'campaigns', params.campaign.id, 'tickets', t.numberLabel);
    batch.delete(ref);
  }

  const names = Array.from(new Set(params.tickets.map((t) => t.participantName)));
  const participantDisplay = names.length === 1 ? names[0] : `${names.length} participantes`;
  const summary = summarizeNumbers(labels);

  const historyRef = doc(collection(db, 'campaigns', params.campaign.id, 'history'));
  batch.set(historyRef, {
    action: 'release',
    description: `Número(s) liberado(s) (${summary}) que estavam com ${participantDisplay}.`,
    participantName: participantDisplay.slice(0, 120),
    numbersSummary: summary,
    numbersCount: labels.length,
    amount: totalAmount,
    adminUser: params.adminUser.slice(0, 60),
    ownerId: uid,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `campaigns/${params.campaign.id}/tickets`);
  }
}
