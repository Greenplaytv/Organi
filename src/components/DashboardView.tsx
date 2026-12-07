import {
  Check,
  Copy,
  Download,
  Flag,
  Grid3X3,
  ImageIcon,
  Pencil,
  Printer,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import type { AppTab, Campaign, DashboardStats } from '../types';
import { copyToClipboard, formatCurrencyBRL, formatDateBR } from '../utils/raffle';

interface DashboardViewProps {
  campaign: Campaign;
  archivedCampaigns: Campaign[];
  stats: DashboardStats;
  onNavigate: (tab: AppTab) => void;
  onEditCampaign: () => void;
  onEndCampaign: () => void;
  onExportCsv: () => void;
  onPrintBoard: () => void;
}

export function DashboardView({
  campaign,
  archivedCampaigns,
  stats,
  onNavigate,
  onEditCampaign,
  onEndCampaign,
  onExportCsv,
  onPrintBoard,
}: DashboardViewProps) {
  const [pixCopied, setPixCopied] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  async function handleCopyPix() {
    if (!campaign.pixKey) return;
    const ok = await copyToClipboard(campaign.pixKey);
    if (ok) {
      setPixCopied(true);
      setTimeout(() => setPixCopied(false), 2500);
    }
  }

  const paidPercent =
    stats.totalNumbers > 0 ? Math.round((stats.paidCount / stats.totalNumbers) * 100) : 0;
  const pendingPercent =
    stats.totalNumbers > 0 ? Math.round((stats.pendingCount / stats.totalNumbers) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight font-display">
            Painel Principal
          </h2>
          <p className="text-sm text-slate-600">
            Resumo financeiro e acompanhamento automático da campanha ativa
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('cartela')}
            className="h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Grid3X3 className="w-4 h-4" />
            Abrir Cartela
          </button>
          <button
            type="button"
            onClick={onPrintBoard}
            className="h-11 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Imprimir
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            className="h-11 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Exportar
          </button>
        </div>
      </div>

      {/* 6 Indicadores automáticos */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Total de números</p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-slate-900 font-mono-num">
            {stats.totalNumbers}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Meta: {formatCurrencyBRL(stats.expectedTotal)}
          </p>
        </div>

        <div className="bg-white border border-emerald-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-emerald-700">Números pagos</p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-emerald-700 font-mono-num">
            {stats.paidCount}
          </p>
          <p className="mt-1 text-xs text-emerald-700/80 tabular-nums">
            {paidPercent}% confirmados
          </p>
        </div>

        <div className="bg-white border border-amber-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-amber-700">Números pendentes</p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-amber-700 font-mono-num">
            {stats.pendingCount}
          </p>
          <p className="mt-1 text-xs text-amber-700/80 tabular-nums">
            {pendingPercent}% aguardando Pix
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Números disponíveis</p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-slate-700 font-mono-num">
            {stats.availableCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {stats.occupancyPercent}% preenchida
          </p>
        </div>

        <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-emerald-800">Total recebido</p>
          <p className="mt-1.5 text-xl sm:text-2xl font-bold text-emerald-800 font-mono-num">
            {formatCurrencyBRL(stats.paidTotal)}
          </p>
          <p className="mt-1 text-xs text-emerald-700">Pagamentos confirmados</p>
        </div>

        <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-amber-800">Total pendente</p>
          <p className="mt-1.5 text-xl sm:text-2xl font-bold text-amber-800 font-mono-num">
            {formatCurrencyBRL(stats.pendingTotal)}
          </p>
          <p className="mt-1 text-xs text-amber-700">A receber de reservas</p>
        </div>
      </div>

      {/* Barra de progresso da cartela */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-semibold text-slate-900">Andamento da cartela</span>
          <span className="text-slate-600 tabular-nums">
            {stats.paidCount} pagos · {stats.pendingCount} pendentes · {stats.availableCount} disponíveis
          </span>
        </div>
        <div className="w-full h-3.5 rounded-full bg-slate-100 overflow-hidden flex">
          {paidPercent > 0 && (
            <div
              style={{ width: `${paidPercent}%` }}
              className="bg-emerald-600 h-full transition-all"
            />
          )}
          {pendingPercent > 0 && (
            <div
              style={{ width: `${pendingPercent}%` }}
              className="bg-amber-400 h-full transition-all"
            />
          )}
        </div>
      </div>

      {/* Prêmio + Pix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col sm:flex-row">
          <div className="sm:w-56 h-48 sm:h-auto bg-slate-100 shrink-0 relative">
            {campaign.prizeImageUrl && !imgFailed ? (
              <img
                src={campaign.prizeImageUrl}
                alt={campaign.prizeName}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 p-4 text-center">
                <ImageIcon className="w-8 h-8 mb-1" />
                <span className="text-xs">Sem foto do prêmio</span>
              </div>
            )}
          </div>
          <div className="p-5 flex-1 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-lg font-bold text-slate-900 font-display">
                  {campaign.prizeName}
                </h3>
                <button
                  type="button"
                  onClick={onEditCampaign}
                  className="h-9 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Editar
                </button>
              </div>
              {campaign.prizeDescription && (
                <p className="text-sm text-slate-600 leading-relaxed">
                  {campaign.prizeDescription}
                </p>
              )}
              <div className="pt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
                <span>Valor: {formatCurrencyBRL(campaign.ticketPrice)} por número</span>
                <span aria-hidden="true">·</span>
                <span>Sorteio: {formatDateBR(campaign.drawDate)}</span>
                <span aria-hidden="true">·</span>
                <span>{campaign.totalNumbers} números</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate('participantes')}
                className="h-11 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Users className="w-4 h-4" />
                Ver Participantes
              </button>
              <button
                type="button"
                onClick={onEndCampaign}
                className="h-11 px-4 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Flag className="w-4 h-4" />
                Encerrar e Iniciar Nova
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <h3 className="text-base font-bold text-slate-900 font-display">
              Dados Pix do Organizador
            </h3>
            <div className="space-y-1 text-sm">
              <p className="text-slate-500">
                Titular:{' '}
                <span className="font-semibold text-slate-900">
                  {campaign.pixHolderName || 'Não informado'}
                </span>
              </p>
              <p className="text-slate-500 break-all">
                Chave Pix:{' '}
                <span className="font-mono-num font-semibold text-slate-900">
                  {campaign.pixKey || 'Não informada'}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={!campaign.pixKey}
            onClick={handleCopyPix}
            className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {pixCopied ? (
              <>
                <Check className="w-4 h-4" />
                Chave Pix copiada!
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                Copiar Chave Pix
              </>
            )}
          </button>
        </div>
      </div>

      {archivedCampaigns.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            Campanhas anteriores encerradas ({archivedCampaigns.length})
          </h3>
          <div className="divide-y divide-slate-100">
            {archivedCampaigns.slice(0, 5).map((old) => (
              <div
                key={old.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <span className="font-medium text-slate-800">{old.prizeName}</span>
                <span className="text-xs text-slate-500 tabular-nums">
                  {old.totalNumbers} números · {formatCurrencyBRL(old.ticketPrice)} · Sorteio{' '}
                  {formatDateBR(old.drawDate)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
