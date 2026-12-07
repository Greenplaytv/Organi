import type { Campaign, DashboardStats, NumberSlot } from '../types';
import { formatCurrencyBRL, formatDateBR } from '../utils/raffle';

interface PrintableCartelaProps {
  campaign: Campaign;
  slots: NumberSlot[];
  stats: DashboardStats;
}

export function PrintableCartela({
  campaign,
  slots,
  stats,
}: PrintableCartelaProps) {
  return (
    <div className="print-only p-6 text-slate-900 bg-white">
      <div className="border-b-2 border-slate-900 pb-4 mb-4 flex items-start justify-between gap-6">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
            RIFA FÁCIL — CARTELA OFICIAL
          </p>
          <h1 className="text-2xl font-extrabold">{campaign.prizeName}</h1>
          {campaign.prizeDescription && (
            <p className="text-xs text-slate-700 max-w-xl">
              {campaign.prizeDescription}
            </p>
          )}
        </div>
        <div className="text-right text-xs space-y-1 shrink-0">
          <p className="font-bold">
            Valor por número: {formatCurrencyBRL(campaign.ticketPrice)}
          </p>
          <p>Sorteio: {formatDateBR(campaign.drawDate)}</p>
          {campaign.pixKey && (
            <p>
              Pix: {campaign.pixKey}
              {campaign.pixHolderName ? ` (${campaign.pixHolderName})` : ''}
            </p>
          )}
          <p className="tabular-nums text-slate-600">
            Pagos: {stats.paidCount} · Pendentes: {stats.pendingCount} · Disponíveis:{' '}
            {stats.availableCount}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-6 text-xs mb-3">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 inline-block border border-emerald-700 bg-emerald-100" />
          [P] Pago
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 inline-block border border-amber-700 bg-amber-100" />
          [R] Reservado / Pendente
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 inline-block border border-slate-400 bg-white" />
          Disponível
        </span>
      </div>

      <div className="grid grid-cols-10 gap-1.5">
        {slots.map((slot) => {
          const boxClass =
            slot.status === 'paid'
              ? 'bg-emerald-50 border-emerald-700'
              : slot.status === 'pending'
                ? 'bg-amber-50 border-amber-700'
                : 'bg-white border-slate-400';
          const shortName = slot.ticket?.participantName.split(' ')[0] || '';
          const mark =
            slot.status === 'paid' ? 'P' : slot.status === 'pending' ? 'R' : '';

          return (
            <div
              key={slot.numberLabel}
              className={`border rounded p-1 text-center min-h-[44px] flex flex-col justify-center ${boxClass}`}
            >
              <span className="text-xs font-bold font-mono-num leading-none">
                {slot.numberLabel}
              </span>
              <span className="text-[9px] truncate mt-0.5 leading-tight">
                {shortName ? `${mark}: ${shortName}` : 'Livre'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
