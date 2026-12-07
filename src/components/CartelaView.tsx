import { Check, CheckSquare, Clock, Printer, Search, Square, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Campaign, DashboardStats, NumberSlot, SlotStatus } from '../types';
import { formatCurrencyBRL } from '../utils/raffle';

interface CartelaViewProps {
  campaign: Campaign;
  slots: NumberSlot[];
  stats: DashboardStats;
  onSelectSingleSlot: (slot: NumberSlot) => void;
  onOpenMultiAction: (slots: NumberSlot[]) => void;
  onQuickBatchStatus: (slots: NumberSlot[], status: 'paid' | 'pending') => Promise<void>;
  onQuickBatchRelease: (slots: NumberSlot[]) => Promise<void>;
  onPrintBoard: () => void;
}

type FilterMode = 'all' | SlotStatus;

export function CartelaView({
  campaign,
  slots,
  stats,
  onSelectSingleSlot,
  onOpenMultiAction,
  onQuickBatchStatus,
  onQuickBatchRelease,
  onPrintBoard,
}: CartelaViewProps) {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [search, setSearch] = useState('');
  const [multiMode, setMultiMode] = useState(false);
  const [selectedLabels, setSelectedLabels] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [confirmReleaseBatch, setConfirmReleaseBatch] = useState(false);

  const filteredSlots = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('pt-BR');
    return slots.filter((s) => {
      if (filter !== 'all' && s.status !== filter) return false;
      if (!q) return true;
      if (s.numberLabel.includes(q)) return true;
      if (s.ticket && s.ticket.participantName.toLocaleLowerCase('pt-BR').includes(q)) {
        return true;
      }
      return false;
    });
  }, [slots, filter, search]);

  const selectedSlots = useMemo(
    () => slots.filter((s) => selectedLabels.has(s.numberLabel)),
    [slots, selectedLabels]
  );

  const selectedOccupied = useMemo(
    () => selectedSlots.filter((s) => s.ticket !== null),
    [selectedSlots]
  );

  function toggleSlotSelection(label: string) {
    setConfirmReleaseBatch(false);
    setSelectedLabels((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  }

  function handleSlotClick(slot: NumberSlot) {
    if (multiMode) {
      toggleSlotSelection(slot.numberLabel);
    } else {
      onSelectSingleSlot(slot);
    }
  }

  function clearSelection() {
    setSelectedLabels(new Set());
    setConfirmReleaseBatch(false);
  }

  async function handleBatchPay() {
    if (selectedOccupied.length === 0) {
      onOpenMultiAction(selectedSlots);
      return;
    }
    setBusy(true);
    try {
      await onQuickBatchStatus(selectedOccupied, 'paid');
      clearSelection();
      setMultiMode(false);
    } finally {
      setBusy(false);
    }
  }

  async function handleBatchRelease() {
    if (selectedOccupied.length === 0) return;
    if (!confirmReleaseBatch) {
      setConfirmReleaseBatch(true);
      return;
    }
    setBusy(true);
    try {
      await onQuickBatchRelease(selectedOccupied);
      clearSelection();
      setMultiMode(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 pb-24 sm:pb-6">
      {/* Cabeçalho e controles */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight font-display">
            Cartela da Rifa
          </h2>
          <p className="text-sm text-slate-600 tabular-nums">
            {campaign.prizeName} · {formatCurrencyBRL(campaign.ticketPrice)} por número
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setMultiMode((prev) => !prev);
              clearSelection();
            }}
            className={`h-11 px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              multiMode
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-300 text-slate-800 hover:bg-slate-50'
            }`}
          >
            {multiMode ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
            {multiMode ? 'Sair da seleção múltipla' : 'Selecionar vários'}
          </button>

          <button
            type="button"
            onClick={onPrintBoard}
            className="h-11 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Imprimir
          </button>
        </div>
      </div>

      {/* Filtros + Busca */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
            {(
              [
                { id: 'all', label: `Todos (${stats.totalNumbers})` },
                { id: 'available', label: `Disponíveis (${stats.availableCount})` },
                { id: 'pending', label: `Pendentes (${stats.pendingCount})` },
                { id: 'paid', label: `Pagos (${stats.paidCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`h-9 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar número ou nome do participante..."
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
            />
          </div>
        </div>

        {/* Legenda acessível (Cor + Ícone + Texto) */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 pt-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-4 rounded bg-emerald-100 border border-emerald-500 inline-flex items-center justify-center text-emerald-700">
              <Check className="w-3 h-3" />
            </span>
            Verde: Pago
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-4 rounded bg-amber-100 border border-amber-500 inline-flex items-center justify-center text-amber-700">
              <Clock className="w-3 h-3" />
            </span>
            Amarelo: Reservado / Pendente
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-4 rounded bg-slate-100 border border-slate-300 inline-block" />
            Cinza: Disponível
          </span>
        </div>
      </div>

      {multiMode && (
        <div className="rounded-xl bg-slate-900 text-white px-4 py-3 text-sm flex items-center justify-between gap-3">
          <span>
            Toque nos números que deseja selecionar juntos para cadastrar ou atualizar em lote.
          </span>
          {selectedSlots.length > 0 && (
            <button
              type="button"
              onClick={clearSelection}
              className="text-xs font-semibold underline shrink-0 cursor-pointer"
            >
              Limpar ({selectedSlots.length})
            </button>
          )}
        </div>
      )}

      {/* Grade de números */}
      {filteredSlots.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
          <p className="text-base font-semibold text-slate-900">Nenhum número encontrado</p>
          <p className="text-sm text-slate-500">
            Ajuste o filtro ou o termo de busca para visualizar os números da cartela.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-2 sm:gap-2.5">
          {filteredSlots.map((slot) => {
            const isSelected = selectedLabels.has(slot.numberLabel);
            const stateClasses =
              slot.status === 'paid'
                ? 'bg-emerald-100 border-emerald-500 text-emerald-950 hover:bg-emerald-200/80'
                : slot.status === 'pending'
                  ? 'bg-amber-100 border-amber-500 text-amber-950 hover:bg-amber-200/80'
                  : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200/70';

            return (
              <button
                key={slot.numberLabel}
                type="button"
                onClick={() => handleSlotClick(slot)}
                title={
                  slot.ticket
                    ? `Nº ${slot.numberLabel} - ${slot.ticket.participantName} (${slot.status === 'paid' ? 'Pago' : 'Pendente'})`
                    : `Nº ${slot.numberLabel} - Disponível`
                }
                className={`relative min-h-[56px] sm:min-h-[60px] rounded-xl border-2 p-1.5 flex flex-col items-center justify-center transition-transform active:scale-95 cursor-pointer ${stateClasses} ${
                  isSelected ? 'ring-2 ring-offset-2 ring-slate-900 border-slate-900' : ''
                }`}
              >
                <span className="text-base sm:text-lg font-bold font-mono-num leading-none">
                  {slot.numberLabel}
                </span>

                {slot.status === 'paid' && (
                  <span className="mt-1 inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-800 max-w-full truncate">
                    <Check className="w-2.5 h-2.5 shrink-0" />
                    <span className="truncate">
                      {slot.ticket?.participantName.split(' ')[0] || 'Pago'}
                    </span>
                  </span>
                )}

                {slot.status === 'pending' && (
                  <span className="mt-1 inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-800 max-w-full truncate">
                    <Clock className="w-2.5 h-2.5 shrink-0" />
                    <span className="truncate">
                      {slot.ticket?.participantName.split(' ')[0] || 'Pend.'}
                    </span>
                  </span>
                )}

                {slot.status === 'available' && (
                  <span className="mt-1 text-[10px] text-slate-500">Livre</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Barra fixa inferior de seleção múltipla */}
      {multiMode && selectedSlots.length > 0 && (
        <div className="fixed bottom-16 md:bottom-4 left-3 right-3 md:left-auto md:right-6 md:w-[540px] z-40 bg-slate-900 text-white rounded-2xl p-4 shadow-xl border border-slate-700 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold tabular-nums">
                {selectedSlots.length} número(s) selecionado(s)
              </p>
              <p className="text-xs text-slate-300 font-mono-num">
                Total: {formatCurrencyBRL(selectedSlots.length * campaign.ticketPrice)}
              </p>
            </div>
            <button
              type="button"
              onClick={clearSelection}
              aria-label="Limpar seleção"
              className="w-9 h-9 rounded-lg hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                onOpenMultiAction(selectedSlots)
              }
              className="h-11 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              Cadastrar Pessoa
            </button>

            {selectedOccupied.length > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={handleBatchPay}
                className="h-11 px-3 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-xs sm:text-sm font-semibold cursor-pointer"
              >
                Confirmar Pagos
              </button>
            )}

            {selectedOccupied.length > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={handleBatchRelease}
                className={`h-11 px-3 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer ${
                  confirmReleaseBatch
                    ? 'bg-red-600 text-white'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
                }`}
              >
                {confirmReleaseBatch ? 'Confirmar Liberação?' : 'Liberar'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
