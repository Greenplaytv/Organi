import { Flag, ImagePlus, Save, Sparkles, Upload } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import type { Campaign, CampaignInput } from '../types';
import {
  compressImageFile,
  isValidPrizeImageUrl,
  PRESET_PRIZE_IMAGES,
} from '../utils/raffle';

interface CampaignFormViewProps {
  mode: 'create' | 'edit' | 'new_after_archive';
  initialCampaign?: Campaign | null;
  onSubmit: (input: CampaignInput) => Promise<void>;
  onCancel?: () => void;
  onRequestEndAndStartNew?: () => void;
}

export function CampaignFormView({
  mode,
  initialCampaign,
  onSubmit,
  onCancel,
  onRequestEndAndStartNew,
}: CampaignFormViewProps) {
  const isEdit = mode === 'edit' && Boolean(initialCampaign);

  const [prizeName, setPrizeName] = useState(
    isEdit ? initialCampaign!.prizeName : ''
  );
  const [prizeDescription, setPrizeDescription] = useState(
    isEdit ? initialCampaign!.prizeDescription : ''
  );
  const [prizeImageUrl, setPrizeImageUrl] = useState(
    isEdit ? initialCampaign!.prizeImageUrl : PRESET_PRIZE_IMAGES[0].url
  );
  const [ticketPrice, setTicketPrice] = useState(
    isEdit ? String(initialCampaign!.ticketPrice) : '10'
  );
  const [drawDate, setDrawDate] = useState(
    isEdit ? initialCampaign!.drawDate : ''
  );
  const [totalNumbers, setTotalNumbers] = useState(
    isEdit ? String(initialCampaign!.totalNumbers) : '100'
  );
  const [pixKey, setPixKey] = useState(isEdit ? initialCampaign!.pixKey : '');
  const [pixHolderName, setPixHolderName] = useState(
    isEdit ? initialCampaign!.pixHolderName : ''
  );

  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploadingImage(true);
    try {
      const compressed = await compressImageFile(file);
      setPrizeImageUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao processar foto.');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const parsedPrice = Number(ticketPrice.replace(',', '.'));
    const parsedTotal = Math.round(Number(totalNumbers));

    if (prizeName.trim().length < 2) {
      setError('Informe o nome do prêmio (mínimo 2 caracteres).');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setError('Informe um valor válido por número.');
      return;
    }
    if (!Number.isInteger(parsedTotal) || parsedTotal < 10 || parsedTotal > 1000) {
      setError('A quantidade de números deve ser entre 10 e 1000.');
      return;
    }
    if (!isValidPrizeImageUrl(prizeImageUrl)) {
      setError('Informe uma URL HTTPS válida ou envie uma foto JPG/PNG.');
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        prizeName: prizeName.trim(),
        prizeDescription: prizeDescription.trim(),
        prizeImageUrl: prizeImageUrl.trim(),
        ticketPrice: parsedPrice,
        drawDate: drawDate.trim(),
        totalNumbers: parsedTotal,
        pixKey: pixKey.trim(),
        pixHolderName: pixHolderName.trim(),
      });
      if (isEdit) {
        setSuccessMsg('Dados da rifa salvos com sucesso.');
        setTimeout(() => setSuccessMsg(''), 3000);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar campanha.');
    } finally {
      setSaving(false);
    }
  }

  const title =
    mode === 'edit'
      ? 'Cadastro da Rifa'
      : mode === 'new_after_archive'
        ? 'Encerrar Atual e Iniciar Nova Campanha'
        : 'Criar Primeira Campanha';

  const subtitle =
    mode === 'edit'
      ? 'Atualize prêmio, valor por número, data do sorteio e dados Pix.'
      : mode === 'new_after_archive'
        ? 'A campanha atual será arquivada e uma nova cartela limpa será aberta.'
        : 'Preencha as informações do prêmio e do Pix para abrir a cartela.';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight font-display">
            {title}
          </h2>
          <p className="text-sm text-slate-600">{subtitle}</p>
        </div>
        {isEdit && onRequestEndAndStartNew && (
          <button
            type="button"
            onClick={onRequestEndAndStartNew}
            className="h-11 px-4 rounded-xl border border-red-300 bg-white hover:bg-red-50 text-red-700 text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Flag className="w-4 h-4" />
            Encerrar e Iniciar Nova
          </button>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-6"
      >
        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}
        {successMsg && (
          <div
            role="status"
            className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 font-medium"
          >
            {successMsg}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Foto do prêmio */}
          <div className="lg:col-span-5 space-y-3">
            <label className="block text-sm font-semibold text-slate-800">
              Foto do prêmio
            </label>
            <div className="aspect-4/3 w-full rounded-2xl border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center">
              {prizeImageUrl ? (
                <img
                  src={prizeImageUrl}
                  alt="Prévia do prêmio"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center text-slate-400 p-4">
                  <ImagePlus className="w-8 h-8 mx-auto mb-1" />
                  <p className="text-xs">Sem imagem selecionada</p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <label className="h-10 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {uploadingImage ? 'Processando...' : 'Enviar foto do celular'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              {PRESET_PRIZE_IMAGES.map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  onClick={() => setPrizeImageUrl(preset.url)}
                  className={`h-10 px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                    prizeImageUrl === preset.url
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div>
              <label
                htmlFor="prize-image-url"
                className="block text-xs font-medium text-slate-500 mb-1"
              >
                Ou cole o link HTTPS da imagem (opcional)
              </label>
              <input
                id="prize-image-url"
                type="text"
                value={prizeImageUrl.startsWith('data:') ? '' : prizeImageUrl}
                onChange={(e) => setPrizeImageUrl(e.target.value)}
                placeholder="https://..."
                className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          {/* Dados principais */}
          <div className="lg:col-span-7 space-y-4">
            <div>
              <label
                htmlFor="prize-name"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Nome do prêmio *
              </label>
              <input
                id="prize-name"
                type="text"
                required
                maxLength={120}
                value={prizeName}
                onChange={(e) => setPrizeName(e.target.value)}
                placeholder="Ex: iPhone 16 Pro Max ou R$ 2.000 no Pix"
                className="w-full h-12 px-4 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label
                htmlFor="prize-description"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Descrição do prêmio
              </label>
              <textarea
                id="prize-description"
                rows={3}
                maxLength={1000}
                value={prizeDescription}
                onChange={(e) => setPrizeDescription(e.target.value)}
                placeholder="Detalhes do prêmio, regras do sorteio (ex: Loteria Federal) ou observações..."
                className="w-full p-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="ticket-price"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Valor do número (R$) *
                </label>
                <input
                  id="ticket-price"
                  type="number"
                  step="0.01"
                  min="0.50"
                  max="100000"
                  required
                  value={ticketPrice}
                  onChange={(e) => setTicketPrice(e.target.value)}
                  className="w-full h-12 px-4 rounded-xl border border-slate-300 text-base font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label
                  htmlFor="total-numbers"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Qtd. de números *
                </label>
                <input
                  id="total-numbers"
                  type="number"
                  min="10"
                  max="1000"
                  required
                  value={totalNumbers}
                  onChange={(e) => setTotalNumbers(e.target.value)}
                  className="w-full h-12 px-4 rounded-xl border border-slate-300 text-base font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  100 números gera de 01 a 99 + 00
                </p>
              </div>

              <div>
                <label
                  htmlFor="draw-date"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Data do sorteio
                </label>
                <input
                  id="draw-date"
                  type="date"
                  value={drawDate}
                  onChange={(e) => setDrawDate(e.target.value)}
                  className="w-full h-12 px-4 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="pix-key"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Chave Pix do organizador
                </label>
                <input
                  id="pix-key"
                  type="text"
                  maxLength={140}
                  value={pixKey}
                  onChange={(e) => setPixKey(e.target.value)}
                  placeholder="CPF, celular, e-mail ou chave aleatória"
                  className="w-full h-12 px-4 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label
                  htmlFor="pix-holder"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Nome do titular do Pix
                </label>
                <input
                  id="pix-holder"
                  type="text"
                  maxLength={120}
                  value={pixHolderName}
                  onChange={(e) => setPixHolderName(e.target.value)}
                  placeholder="Nome completo que aparece no banco"
                  className="w-full h-12 px-4 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="h-12 px-6 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold cursor-pointer"
            >
              Cancelar
            </button>
          )}
          <button
            type="submit"
            disabled={saving || uploadingImage}
            className="h-12 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {mode === 'edit' ? (
              <Save className="w-4 h-4" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            {saving
              ? 'Salvando...'
              : mode === 'edit'
                ? 'Salvar Alterações'
                : mode === 'new_after_archive'
                  ? 'Encerrar Atual e Iniciar Nova Rifa'
                  : 'Iniciar Campanha'}
          </button>
        </div>
      </form>
    </div>
  );
}
