import { Check, CheckCheck, Clock, Copy, Search, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Campaign, NumberSlot, ParticipantSummary, Ticket } from '../types';
import { copyToClipboard, formatCurrencyBRL } from '../utils/raffle';

interface ParticipantsViewProps {
  campaign: Campaign;
  participants: ParticipantSummary[];
  initialSearch?: string;
  onConfirmAllPending: (participant: ParticipantSummary) => Promise<void>;
  onSelectTicketSlot: (slot: NumberSlot) => void;
}

type ParticipantFilter = 'all' | 'pending' | 'paid';

export function ParticipantsView({
  campaign,
  participants,
  initialSearch = '',
  onConfirmAllPending,
  onSelectTicketSlot,
}: ParticipantsViewProps) {
  const [search, setSearch] = useState(initialSearch);
  const [filter, setFilter] = useState<ParticipantFilter>('all');
  const [confirmingKey, setConfirmingKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('pt-BR');
    return participants.filter((p) => {
      if (filter === 'pending' && p.pendingCount === 0) return false;
      if (filter === 'paid' && p.pendingCount > 0) return false;
      if (!q) return true;
      if (p.name.toLocaleLowerCase('pt-BR').includes(q)) return true;
      return p.tickets.some((t) => t.numberLabel.includes(q));
    });
  }, [participants, search, filter]);

  async function handleConfirmAll(participant: ParticipantSummary) {
    setConfirmingKey(participant.key);
    try {
      await onConfirmAllPending(participant);
    } finally {
      setConfirmingKey(null);
    }
  }

  async function handleCopyCharge(participant: ParticipantSummary) {
    const pendingTickets = participant.tickets.filter((t) => t.status === 'pending');
    const numbersList = pendingTickets.map((t) => t.numberLabel).join(', ');
    const pixInfo = campaign.pixKey
      ? `Chave Pix: ${campaign.pixKey}${campaign.pixHolderName ? ` (${campaign.pixHolderName})` : ''}`
      : 'Chave Pix não informada';
    const message = `Olá, ${participant.name}! Segue o resumo da rifa "${campaign.prizeName}":\nNúmeros pendentes: ${numbersList}\nTotal: ${formatCurrencyBRL(participant.pendingAmount)}\n${pixInfo}`;
    const ok = await copyToClipboard(message);
    if (ok) {
      setCopiedKey(participant.key);
      setTimeout(() => setCopiedKey(null), 2500);
    }
  }

  function ticketToSlot(ticket: Ticket): NumberSlot {
    return {
      numberLabel: ticket.numberLabel,
      numberOrder: ticket.numberOrder,
      status: ticket.status,
      ticket,
    };
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight font-display">
          Participantes
        </h2>
        <p className="text-sm text-slate-600">
          Consulte todos os números por pessoa e confirme pagamentos pendentes de uma só vez
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar participante pelo nome ou número..."
            className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
          {(
            [
              { id: 'all', label: `Todos (${participants.length})` },
              {
                id: 'pending',
                label: `Pendentes (${participants.filter((p) => p.pendingCount > 0).length})`,
              },
              {
                id: 'paid',
                label: `Quitados (${participants.filter((p) => p.pendingCount === 0).length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`h-9 px-3 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
          <Users className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-base font-semibold text-slate-900">
            {participants.length === 0
              ? 'Nenhum participante registrado ainda'
              : 'Nenhum participante encontrado com essa busca'}
          </p>
          <p className="text-sm text-slate-500">
            Toque nos números da cartela para cadastrar participantes.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((p) => (
            <div
              key={p.key}
              className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">{p.name}</h3>
                  <p className="text-xs sm:text-sm text-slate-600 tabular-nums">
                    {p.tickets.length} número(s) · Pago:{' '}
                    <span className="font-semibold text-emerald-700">
                      {formatCurrencyBRL(p.paidAmount)}
                    </span>
                    {p.pendingCount > 0 && (
                      <>
                        {' '}
                        · Pendente:{' '}
                        <span className="font-semibold text-amber-700">
                          {formatCurrencyBRL(p.pendingAmount)}
                        </span>
                      </>
                    )}
                  </p>
                </div>

                {p.pendingCount > 0 && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyCharge(p)}
                      className="h-11 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedKey === p.key ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-600" />
                          Cobrança copiada!
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          Copiar cobrança Pix
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={confirmingKey === p.key}
                      onClick={() => handleConfirmAll(p)}
                      className="h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCheck className="w-4 h-4" />
                      {confirmingKey === p.key
                        ? 'Confirmando...'
                        : `Confirmar todos (${p.pendingCount})`}
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {p.tickets.map((ticket) => (
                  <button
                    key={ticket.numberLabel}
                    type="button"
                    onClick={() => onSelectTicketSlot(ticketToSlot(ticket))}
                    className={`min-h-[40px] px-3 rounded-xl border text-sm font-bold font-mono-num inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      ticket.status === 'paid'
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-900 hover:bg-emerald-100'
                        : 'bg-amber-50 border-amber-400 text-amber-900 hover:bg-amber-100'
                    }`}
                  >
                    {ticket.status === 'paid' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-amber-700" />
                    )}
                    {ticket.numberLabel}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
