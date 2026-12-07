import { Check, Clock, Trash2, Users, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { Campaign, NumberSlot, TicketStatus } from '../types';
import { formatCurrencyBRL } from '../utils/raffle';

interface NumberActionSheetProps {
  campaign: Campaign;
  slots: NumberSlot[];
  existingParticipantNames: string[];
  onClose: () => void;
  onSaveParticipant: (params: {
    slots: NumberSlot[];
    participantName: string;
    status: TicketStatus;
  }) => Promise<void>;
  onUpdateStatus: (slots: NumberSlot[], status: TicketStatus) => Promise<void>;
  onRenameTicket: (slot: NumberSlot, newName: string) => Promise<void>;
  onReleaseTickets: (slots: NumberSlot[]) => Promise<void>;
  onViewParticipant: (name: string) => void;
}

export function NumberActionSheet({
  campaign,
  slots,
  existingParticipantNames,
  onClose,
  onSaveParticipant,
  onUpdateStatus,
  onRenameTicket,
  onReleaseTickets,
  onViewParticipant,
}: NumberActionSheetProps) {
  const isSingle = slots.length === 1;
  const singleSlot = isSingle ? slots[0] : null;
  const isOccupiedSingle = Boolean(singleSlot?.ticket);

  const [participantName, setParticipantName] = useState(
    singleSlot?.ticket?.participantName || ''
  );
  const [status, setStatus] = useState<TicketStatus>(
    singleSlot?.ticket?.status || 'paid'
  );
  const [confirmRelease, setConfirmRelease] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setParticipantName(singleSlot?.ticket?.participantName || '');
    setStatus(singleSlot?.ticket?.status || 'paid');
    setConfirmRelease(false);
    setError('');
  }, [slots, singleSlot]);

  if (slots.length === 0) return null;

  const numbersTitle = isSingle
    ? `Número ${singleSlot!.numberLabel}`
    : `${slots.length} números selecionados`;
  const totalAmount = slots.length * campaign.ticketPrice;

  async function handleSubmitNewOrAssign(e: FormEvent) {
    e.preventDefault();
    if (!participantName.trim()) {
      setError('Digite o nome do participante.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onSaveParticipant({ slots, participantName, status });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRename() {
    if (!singleSlot?.ticket) return;
    if (!participantName.trim()) {
      setError('Digite o nome do participante.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onRenameTicket(singleSlot, participantName);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao alterar nome.');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(nextStatus: TicketStatus) {
    setError('');
    setSaving(true);
    try {
      await onUpdateStatus(slots, nextStatus);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar status.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRelease() {
    if (!confirmRelease) {
      setConfirmRelease(true);
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onReleaseTickets(slots);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao liberar número.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-xl font-bold text-slate-900 font-display">
              {numbersTitle}
            </h3>
            <p className="text-sm text-slate-600 tabular-nums">
              Valor total: {formatCurrencyBRL(totalAmount)}
              {!isSingle && (
                <> · {slots.map((s) => s.numberLabel).join(', ')}</>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="w-10 h-10 rounded-xl hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {!isOccupiedSingle ? (
          <form onSubmit={handleSubmitNewOrAssign} className="space-y-4">
            <div>
              <label
                htmlFor="participant-name"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Nome do participante
              </label>
              <input
                id="participant-name"
                type="text"
                autoFocus
                required
                maxLength={120}
                value={participantName}
                onChange={(e) => setParticipantName(e.target.value)}
                placeholder="Ex: Maria Aparecida"
                className="w-full h-12 px-4 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            {existingParticipantNames.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-500">
                  Ou selecione um participante já cadastrado:
                </p>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {existingParticipantNames.slice(0, 12).map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setParticipantName(name)}
                      className="h-8 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-800 cursor-pointer"
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <p className="text-sm font-medium text-slate-700">Situação do pagamento</p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setStatus('paid')}
                  className={`h-12 rounded-xl border-2 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    status === 'paid'
                      ? 'bg-emerald-50 border-emerald-600 text-emerald-800'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Check className="w-4 h-4" />
                  Pago
                </button>
                <button
                  type="button"
                  onClick={() => setStatus('pending')}
                  className={`h-12 rounded-xl border-2 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    status === 'pending'
                      ? 'bg-amber-50 border-amber-500 text-amber-800'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Clock className="w-4 h-4" />
                  Pendente
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full h-12 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-semibold text-base transition-colors cursor-pointer"
            >
              {saving
                ? 'Salvando...'
                : isSingle
                  ? 'Salvar número'
                  : `Salvar ${slots.length} números`}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500">Situação atual</p>
                <p
                  className={`text-sm font-bold inline-flex items-center gap-1.5 mt-0.5 ${
                    singleSlot?.status === 'paid' ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {singleSlot?.status === 'paid' ? (
                    <>
                      <Check className="w-4 h-4" /> Pago
                    </>
                  ) : (
                    <>
                      <Clock className="w-4 h-4" /> Reservado / Pendente
                    </>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (singleSlot?.ticket) {
                    onClose();
                    onViewParticipant(singleSlot.ticket.participantName);
                  }
                }}
                className="h-10 px-3 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                Ver números da pessoa
              </button>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="edit-participant-name"
                className="block text-sm font-medium text-slate-700"
              >
                Nome do participante
              </label>
              <div className="flex gap-2">
                <input
                  id="edit-participant-name"
                  type="text"
                  maxLength={120}
                  value={participantName}
                  onChange={(e) => setParticipantName(e.target.value)}
                  className="flex-1 h-12 px-4 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <button
                  type="button"
                  disabled={
                    saving ||
                    !participantName.trim() ||
                    participantName.trim() === singleSlot?.ticket?.participantName
                  }
                  onClick={handleRename}
                  className="h-12 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
                >
                  Alterar nome
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={saving || singleSlot?.status === 'paid'}
                onClick={() => handleStatusChange('paid')}
                className="h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                Marcar Pago
              </button>
              <button
                type="button"
                disabled={saving || singleSlot?.status === 'pending'}
                onClick={() => handleStatusChange('pending')}
                className="h-12 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Clock className="w-4 h-4" />
                Marcar Pendente
              </button>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={handleRelease}
              className={`w-full h-12 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                confirmRelease
                  ? 'bg-red-600 border-red-600 text-white hover:bg-red-700'
                  : 'bg-white border-red-300 text-red-700 hover:bg-red-50'
              }`}
            >
              <Trash2 className="w-4 h-4" />
              {confirmRelease
                ? 'Clique novamente para liberar este número'
                : 'Liberar número (tornar disponível)'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
