import { History } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { HistoryAction, HistoryEntry } from '../types';
import { formatCurrencyBRL, formatTimestampBR } from '../utils/raffle';

interface HistoryViewProps {
  entries: HistoryEntry[];
}

const ACTION_LABELS: Record<HistoryAction, string> = {
  reserve: 'Reserva',
  pay: 'Pagamento',
  batch_pay: 'Pagamento em lote',
  pending: 'Marcado pendente',
  rename: 'Alteração de nome',
  release: 'Liberação',
  campaign_create: 'Campanha criada',
  campaign_update: 'Rifa atualizada',
  campaign_end: 'Campanha encerrada',
};

export function HistoryView({ entries }: HistoryViewProps) {
  const [filter, setFilter] = useState<'all' | 'payments' | 'changes'>('all');

  const filtered = useMemo(() => {
    if (filter === 'payments') {
      return entries.filter((e) => e.action === 'pay' || e.action === 'batch_pay');
    }
    if (filter === 'changes') {
      return entries.filter((e) => e.action !== 'pay' && e.action !== 'batch_pay');
    }
    return entries;
  }, [entries, filter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight font-display">
            Histórico de Alterações e Pagamentos
          </h2>
          <p className="text-sm text-slate-600">
            Registro automático de cada movimentação na cartela
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl self-start">
          {(
            [
              { id: 'all', label: 'Tudo' },
              { id: 'payments', label: 'Pagamentos' },
              { id: 'changes', label: 'Alterações' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`h-9 px-3 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer ${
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
          <History className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-base font-semibold text-slate-900">
            Nenhuma movimentação registrada
          </p>
          <p className="text-sm text-slate-500">
            Reservas, pagamentos e alterações aparecerão aqui automaticamente.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
          {filtered.map((entry) => {
            const isPay = entry.action === 'pay' || entry.action === 'batch_pay';
            const isRelease = entry.action === 'release' || entry.action === 'campaign_end';
            const typeColor = isPay
              ? 'text-emerald-700'
              : isRelease
                ? 'text-red-700'
                : 'text-slate-700';

            return (
              <div
                key={entry.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <span className={`font-bold ${typeColor}`}>
                      {ACTION_LABELS[entry.action] || entry.action}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="text-slate-500 font-mono-num">
                      {formatTimestampBR(entry.createdAt)}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="text-slate-500">Admin: {entry.adminUser}</span>
                  </div>
                  <p className="text-sm text-slate-900">{entry.description}</p>
                </div>

                {entry.amount > 0 && (
                  <p
                    className={`text-sm font-bold font-mono-num shrink-0 ${
                      isPay ? 'text-emerald-700' : 'text-slate-700'
                    }`}
                  >
                    {formatCurrencyBRL(entry.amount)}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
