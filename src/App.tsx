import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  FileText,
  Grid3X3,
  History,
  LayoutDashboard,
  Shield,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CartelaView } from './components/CartelaView';
import { CampaignFormView } from './components/CampaignFormView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HistoryView } from './components/HistoryView';
import { LoginScreen } from './components/LoginScreen';
import { NumberActionSheet } from './components/NumberActionSheet';
import { ParticipantsView } from './components/ParticipantsView';
import { PrintableCartela } from './components/PrintableCartela';
import { SettingsModal } from './components/SettingsModal';
import { auth, resolveFirebaseRedirectResult, signOutFirebase } from './firebase';
import {
  archiveAndStartNewCampaign,
  createCampaign,
  releaseTicketsBatch,
  renameTicketParticipant,
  saveTicketsForParticipant,
  subscribeCampaigns,
  subscribeHistory,
  subscribeTickets,
  updateCampaign,
  updateExistingTicketsStatus,
} from './services/firestoreRaffle';
import type {
  AdminSession,
  AppTab,
  Campaign,
  CampaignInput,
  HistoryEntry,
  NumberSlot,
  ParticipantSummary,
  Ticket,
  TicketStatus,
} from './types';
import {
  computeStats,
  exportCampaignCsv,
  generateNumberSlots,
  groupParticipants,
} from './utils/raffle';

function RifaFacilApp() {
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(false);

  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [campaignsLoaded, setCampaignsLoaded] = useState(false);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>([]);
  const [firestoreError, setFirestoreError] = useState<Error | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('painel');
  const [sheetSlots, setSheetSlots] = useState<NumberSlot[]>([]);
  const [participantSearchPrefill, setParticipantSearchPrefill] = useState('');
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showArchiveNewModal, setShowArchiveNewModal] = useState(false);
  const [toast, setToast] = useState<string>('');

  if (firestoreError) {
    throw firestoreError;
  }

  useEffect(() => {
    void resolveFirebaseRedirectResult();
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setFirebaseAuthReady(true);
    });
    return unsub;
  }, []);

  const uid = firebaseUser?.uid || null;
  const isFullyAuthenticated = Boolean(adminSession && firebaseAuthReady && uid);

  useEffect(() => {
    if (!isFullyAuthenticated || !uid) {
      setCampaigns([]);
      setCampaignsLoaded(false);
      return;
    }
    const unsub = subscribeCampaigns(
      uid,
      (list) => {
        setCampaigns(list);
        setCampaignsLoaded(true);
      },
      (err) => setFirestoreError(err)
    );
    return unsub;
  }, [isFullyAuthenticated, uid]);

  const activeCampaign = useMemo(
    () => campaigns.find((c) => c.status === 'active') || null,
    [campaigns]
  );

  const archivedCampaigns = useMemo(
    () => campaigns.filter((c) => c.status === 'archived'),
    [campaigns]
  );

  const activeCampaignId = activeCampaign?.id || null;

  useEffect(() => {
    if (!isFullyAuthenticated || !uid || !activeCampaignId) {
      setTickets([]);
      setHistoryEntries([]);
      return;
    }
    const unsubTickets = subscribeTickets(
      activeCampaignId,
      uid,
      (list) => setTickets(list),
      (err) => setFirestoreError(err)
    );
    const unsubHistory = subscribeHistory(
      activeCampaignId,
      uid,
      (list) => setHistoryEntries(list),
      (err) => setFirestoreError(err)
    );
    return () => {
      unsubTickets();
      unsubHistory();
    };
  }, [isFullyAuthenticated, uid, activeCampaignId]);

  const slots = useMemo(() => {
    if (!activeCampaign) return [];
    return generateNumberSlots(activeCampaign.totalNumbers, tickets);
  }, [activeCampaign, tickets]);

  const stats = useMemo(() => {
    if (!activeCampaign) {
      return computeStats(100, 10, []);
    }
    return computeStats(
      activeCampaign.totalNumbers,
      activeCampaign.ticketPrice,
      tickets
    );
  }, [activeCampaign, tickets]);

  const participants = useMemo(() => groupParticipants(tickets), [tickets]);
  const existingParticipantNames = useMemo(
    () => participants.map((p) => p.name),
    [participants]
  );

  function notify(message: string) {
    setToast(message);
    setTimeout(() => setToast(''), 2800);
  }

  async function handleLogoutAll() {
    setShowSettingsModal(false);
    setAdminSession(null);
    setActiveTab('painel');
    await signOutFirebase();
  }

  if (!adminSession || !firebaseUser) {
    return (
      <LoginScreen
        adminSession={adminSession}
        firebaseUser={firebaseUser}
        firebaseAuthReady={firebaseAuthReady}
        onAdminAuthenticated={setAdminSession}
        onAdminLogout={() => setAdminSession(null)}
      />
    );
  }

  async function handleCreateCampaign(input: CampaignInput) {
    await createCampaign(input, adminSession!.username);
    setActiveTab('painel');
    notify('Campanha iniciada com sucesso!');
  }

  async function handleUpdateCampaign(input: CampaignInput) {
    if (!activeCampaign) return;
    await updateCampaign(activeCampaign.id, input, adminSession!.username);
    notify('Dados da rifa atualizados!');
  }

  async function handleArchiveAndStartNew(input: CampaignInput) {
    if (!activeCampaign) return;
    await archiveAndStartNewCampaign(
      activeCampaign.id,
      input,
      adminSession!.username
    );
    setShowArchiveNewModal(false);
    setActiveTab('painel');
    notify('Campanha anterior encerrada e nova rifa iniciada!');
  }

  async function handleSaveParticipant(params: {
    slots: NumberSlot[];
    participantName: string;
    status: TicketStatus;
  }) {
    if (!activeCampaign) return;
    await saveTicketsForParticipant({
      campaign: activeCampaign,
      slots: params.slots,
      participantName: params.participantName,
      status: params.status,
      adminUser: adminSession!.username,
    });
    notify('Número(s) salvos na cartela!');
  }

  async function handleUpdateTicketsStatus(
    targetSlots: NumberSlot[],
    nextStatus: TicketStatus
  ) {
    if (!activeCampaign) return;
    const targetTickets = targetSlots
      .map((s) => s.ticket)
      .filter((t): t is Ticket => t !== null);
    if (targetTickets.length === 0) return;

    await updateExistingTicketsStatus({
      campaign: activeCampaign,
      tickets: targetTickets,
      nextStatus,
      adminUser: adminSession!.username,
    });
    notify(
      nextStatus === 'paid'
        ? 'Pagamento confirmado!'
        : 'Marcado como pendente.'
    );
  }

  async function handleRenameTicket(slot: NumberSlot, newName: string) {
    if (!activeCampaign || !slot.ticket) return;
    await renameTicketParticipant({
      campaign: activeCampaign,
      ticket: slot.ticket,
      newName,
      adminUser: adminSession!.username,
    });
    notify('Nome do participante atualizado!');
  }

  async function handleReleaseTickets(targetSlots: NumberSlot[]) {
    if (!activeCampaign) return;
    const targetTickets = targetSlots
      .map((s) => s.ticket)
      .filter((t): t is Ticket => t !== null);
    if (targetTickets.length === 0) return;

    await releaseTicketsBatch({
      campaign: activeCampaign,
      tickets: targetTickets,
      adminUser: adminSession!.username,
    });
    notify('Número(s) liberados e disponíveis novamente.');
  }

  async function handleConfirmAllPending(participant: ParticipantSummary) {
    if (!activeCampaign) return;
    const pendingTickets = participant.tickets.filter(
      (t) => t.status === 'pending'
    );
    if (pendingTickets.length === 0) return;

    await updateExistingTicketsStatus({
      campaign: activeCampaign,
      tickets: pendingTickets,
      nextStatus: 'paid',
      adminUser: adminSession!.username,
      isBatchConfirm: true,
    });
    notify(`Todos os números de ${participant.name} confirmados como pagos!`);
  }

  function handlePrintBoard() {
    window.print();
  }

  function handleExportCsv() {
    if (!activeCampaign) return;
    exportCampaignCsv(activeCampaign, slots, participants, stats);
    notify('Relatório CSV exportado!');
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar (3-zone contract, <= 15% mobile height combined with bottom bar) */}
      <header className="no-print sticky top-0 z-30 h-12 md:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto h-full px-4 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('painel')}
            className="text-lg md:text-xl font-extrabold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0 cursor-pointer"
          >
            RIFA FÁCIL
          </button>

          {activeCampaign && (
            <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-600">
              {(
                [
                  { id: 'painel', label: 'Painel' },
                  { id: 'cartela', label: 'Cartela' },
                  { id: 'participantes', label: 'Participantes' },
                  { id: 'historico', label: 'Histórico' },
                  { id: 'rifa', label: 'Cadastro da Rifa' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'participantes') {
                      setParticipantSearchPrefill('');
                    }
                    setActiveTab(item.id);
                  }}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === item.id
                      ? 'border-emerald-600 text-slate-900'
                      : 'border-transparent hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          )}

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setShowSettingsModal(true)}
              className="h-9 md:h-10 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs md:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              Senha & Conta
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="no-print max-w-6xl mx-auto px-4 pt-5 pb-20 md:pb-12">
        {!campaignsLoaded ? (
          <div className="py-20 text-center space-y-3">
            <div className="w-8 h-8 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm text-slate-600">Carregando dados da rifa...</p>
          </div>
        ) : !activeCampaign ? (
          <CampaignFormView mode="create" onSubmit={handleCreateCampaign} />
        ) : (
          <>
            {activeTab === 'painel' && (
              <DashboardView
                campaign={activeCampaign}
                archivedCampaigns={archivedCampaigns}
                stats={stats}
                onNavigate={setActiveTab}
                onEditCampaign={() => setActiveTab('rifa')}
                onEndCampaign={() => setShowArchiveNewModal(true)}
                onExportCsv={handleExportCsv}
                onPrintBoard={handlePrintBoard}
              />
            )}

            {activeTab === 'cartela' && (
              <CartelaView
                campaign={activeCampaign}
                slots={slots}
                stats={stats}
                onSelectSingleSlot={(slot) => setSheetSlots([slot])}
                onOpenMultiAction={(multiSlots) => setSheetSlots(multiSlots)}
                onQuickBatchStatus={handleUpdateTicketsStatus}
                onQuickBatchRelease={handleReleaseTickets}
                onPrintBoard={handlePrintBoard}
              />
            )}

            {activeTab === 'participantes' && (
              <ParticipantsView
                key={participantSearchPrefill}
                campaign={activeCampaign}
                participants={participants}
                initialSearch={participantSearchPrefill}
                onConfirmAllPending={handleConfirmAllPending}
                onSelectTicketSlot={(slot) => setSheetSlots([slot])}
              />
            )}

            {activeTab === 'historico' && <HistoryView entries={historyEntries} />}

            {activeTab === 'rifa' && (
              <CampaignFormView
                mode="edit"
                initialCampaign={activeCampaign}
                onSubmit={handleUpdateCampaign}
                onRequestEndAndStartNew={() => setShowArchiveNewModal(true)}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      {activeCampaign && (
        <nav className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5">
          {(
            [
              { id: 'painel', label: 'Painel', Icon: LayoutDashboard },
              { id: 'cartela', label: 'Cartela', Icon: Grid3X3 },
              { id: 'participantes', label: 'Pessoas', Icon: Users },
              { id: 'historico', label: 'Histórico', Icon: History },
              { id: 'rifa', label: 'Rifa', Icon: FileText },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (id === 'participantes') {
                    setParticipantSearchPrefill('');
                  }
                  setActiveTab(id);
                }}
                className={`flex flex-col items-center justify-center min-h-[44px] transition-colors cursor-pointer ${
                  active ? 'text-emerald-700 font-bold' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] mt-0.5 leading-none">{label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Printable Board */}
      {activeCampaign && (
        <PrintableCartela
          campaign={activeCampaign}
          slots={slots}
          stats={stats}
        />
      )}

      {/* Number Action Bottom Sheet */}
      {activeCampaign && sheetSlots.length > 0 && (
        <NumberActionSheet
          campaign={activeCampaign}
          slots={sheetSlots}
          existingParticipantNames={existingParticipantNames}
          onClose={() => setSheetSlots([])}
          onSaveParticipant={handleSaveParticipant}
          onUpdateStatus={handleUpdateTicketsStatus}
          onRenameTicket={handleRenameTicket}
          onReleaseTickets={handleReleaseTickets}
          onViewParticipant={(name) => {
            setParticipantSearchPrefill(name);
            setActiveTab('participantes');
          }}
        />
      )}

      {/* Archive & Start New Campaign Modal */}
      {showArchiveNewModal && activeCampaign && (
        <div
          className="no-print fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowArchiveNewModal(false)}
        >
          <div
            className="w-full sm:max-w-3xl bg-slate-50 rounded-t-3xl sm:rounded-2xl p-4 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <CampaignFormView
              mode="new_after_archive"
              onSubmit={handleArchiveAndStartNew}
              onCancel={() => setShowArchiveNewModal(false)}
            />
          </div>
        </div>
      )}

      {/* Admin Settings Modal */}
      {showSettingsModal && (
        <SettingsModal
          adminSession={adminSession}
          firebaseEmail={firebaseUser.email}
          onClose={() => setShowSettingsModal(false)}
          onSessionUpdated={setAdminSession}
          onLogoutAll={handleLogoutAll}
        />
      )}

      {/* Toast feedback */}
      {toast && (
        <div
          role="status"
          className="no-print fixed top-16 right-4 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <RifaFacilApp />
    </ErrorBoundary>
  );
}
