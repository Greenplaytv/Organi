import type { Timestamp } from 'firebase/firestore';
import type {
  Campaign,
  DashboardStats,
  NumberSlot,
  ParticipantSummary,
  Ticket,
} from '../types';

export const PRESET_PRIZE_IMAGES = [
  {
    label: 'Smartphone Pro',
    url: '/src/assets/images/premio_smartphone_pro_1796595035468.jpg',
  },
  {
    label: 'Kit Prêmio Especial',
    url: '/src/assets/images/premio_pix_especial_1796595036593.jpg',
  },
];

export function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatDateBR(isoDate: string): string {
  if (!isoDate) return 'Data a definir';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatTimestampBR(ts: Timestamp | null | undefined): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Agora';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(ts.toDate());
}

export function formatNumberLabel(order: number, totalNumbers: number): string {
  if (totalNumbers === 100) {
    if (order === 100) return '00';
    return String(order).padStart(2, '0');
  }
  if (totalNumbers === 1000) {
    if (order === 1000) return '000';
    return String(order).padStart(3, '0');
  }
  const padLen = Math.max(2, String(totalNumbers).length);
  return String(order).padStart(padLen, '0');
}

export function generateNumberSlots(
  totalNumbers: number,
  tickets: Ticket[]
): NumberSlot[] {
  const byLabel = new Map<string, Ticket>();
  for (const t of tickets) {
    byLabel.set(t.numberLabel, t);
  }

  const slots: NumberSlot[] = [];
  for (let i = 1; i <= totalNumbers; i += 1) {
    const label = formatNumberLabel(i, totalNumbers);
    const ticket = byLabel.get(label) || null;
    slots.push({
      numberLabel: label,
      numberOrder: i,
      status: ticket ? ticket.status : 'available',
      ticket,
    });
  }
  return slots;
}

export function computeStats(
  totalNumbers: number,
  ticketPrice: number,
  tickets: Ticket[]
): DashboardStats {
  let paidCount = 0;
  let pendingCount = 0;
  let paidTotal = 0;
  let pendingTotal = 0;

  for (const t of tickets) {
    if (t.numberOrder > totalNumbers) continue;
    const val = Number.isFinite(t.amount) ? t.amount : ticketPrice;
    if (t.status === 'paid') {
      paidCount += 1;
      paidTotal += val;
    } else {
      pendingCount += 1;
      pendingTotal += val;
    }
  }

  const availableCount = Math.max(0, totalNumbers - paidCount - pendingCount);
  const expectedTotal = totalNumbers * ticketPrice;
  const occupancyPercent =
    totalNumbers > 0 ? Math.round(((paidCount + pendingCount) / totalNumbers) * 100) : 0;

  return {
    totalNumbers,
    paidCount,
    pendingCount,
    availableCount,
    paidTotal,
    pendingTotal,
    expectedTotal,
    occupancyPercent,
  };
}

export function groupParticipants(tickets: Ticket[]): ParticipantSummary[] {
  const map = new Map<string, ParticipantSummary>();

  const sorted = [...tickets].sort((a, b) => a.numberOrder - b.numberOrder);
  for (const t of sorted) {
    const cleanName = t.participantName.trim();
    const key = cleanName.toLocaleLowerCase('pt-BR');
    let group = map.get(key);
    if (!group) {
      group = {
        key,
        name: cleanName,
        tickets: [],
        paidCount: 0,
        pendingCount: 0,
        paidAmount: 0,
        pendingAmount: 0,
        totalAmount: 0,
      };
      map.set(key, group);
    }
    group.tickets.push(t);
    if (t.status === 'paid') {
      group.paidCount += 1;
      group.paidAmount += t.amount;
    } else {
      group.pendingCount += 1;
      group.pendingAmount += t.amount;
    }
    group.totalAmount += t.amount;
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.pendingCount !== a.pendingCount) return b.pendingCount - a.pendingCount;
    return a.name.localeCompare(b.name, 'pt-BR');
  });
}

export function isValidPrizeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.length > 150000) return false;
  return (
    /^\/src\/assets\/images\/[a-zA-Z0-9_-]+\.jpg$/.test(trimmed) ||
    /^https:\/\/[^\s]+$/.test(trimmed) ||
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)
  );
}

export async function compressImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Arquivo de imagem inválido.'));
    image.src = dataUrl;
  });

  const maxDim = 640;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Falha ao processar imagem.');
  }
  ctx.drawImage(img, 0, 0, width, height);

  let quality = 0.78;
  let result = canvas.toDataURL('image/jpeg', quality);
  while (result.length > 135000 && quality > 0.35) {
    quality -= 0.1;
    result = canvas.toDataURL('image/jpeg', quality);
  }

  if (result.length > 145000) {
    throw new Error('A imagem ainda ficou muito grande. Escolha uma foto menor.');
  }
  return result;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[;"\n\r,]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportCampaignCsv(
  campaign: Campaign,
  slots: NumberSlot[],
  participants: ParticipantSummary[],
  stats: DashboardStats
): void {
  const lines: string[] = [];
  lines.push('RELATORIO DA RIFA - RIFA FACIL');
  lines.push(`Premio;${escapeCsvCell(campaign.prizeName)}`);
  lines.push(`Descricao;${escapeCsvCell(campaign.prizeDescription)}`);
  lines.push(`Valor por numero;${escapeCsvCell(formatCurrencyBRL(campaign.ticketPrice))}`);
  lines.push(`Data do sorteio;${escapeCsvCell(formatDateBR(campaign.drawDate))}`);
  lines.push(`Chave Pix;${escapeCsvCell(campaign.pixKey || 'Nao informada')}`);
  lines.push(`Titular Pix;${escapeCsvCell(campaign.pixHolderName || 'Nao informado')}`);
  lines.push('');
  lines.push('RESUMO FINANCEIRO');
  lines.push(`Total de numeros;${stats.totalNumbers}`);
  lines.push(`Numeros pagos;${stats.paidCount}`);
  lines.push(`Numeros pendentes;${stats.pendingCount}`);
  lines.push(`Numeros disponiveis;${stats.availableCount}`);
  lines.push(`Total recebido;${escapeCsvCell(formatCurrencyBRL(stats.paidTotal))}`);
  lines.push(`Total pendente;${escapeCsvCell(formatCurrencyBRL(stats.pendingTotal))}`);
  lines.push('');
  lines.push('PARTICIPANTES');
  lines.push('Participante;Qtd Numeros;Pagos;Pendentes;Valor Pago;Valor Pendente;Numeros');
  for (const p of participants) {
    const nums = p.tickets.map((t) => t.numberLabel).join(', ');
    lines.push(
      [
        escapeCsvCell(p.name),
        p.tickets.length,
        p.paidCount,
        p.pendingCount,
        escapeCsvCell(formatCurrencyBRL(p.paidAmount)),
        escapeCsvCell(formatCurrencyBRL(p.pendingAmount)),
        escapeCsvCell(nums),
      ].join(';')
    );
  }
  lines.push('');
  lines.push('CARTELA COMPLETA');
  lines.push('Numero;Status;Participante;Valor');
  for (const s of slots) {
    const statusLabel =
      s.status === 'paid'
        ? 'Pago'
        : s.status === 'pending'
          ? 'Pendente'
          : 'Disponivel';
    lines.push(
      [
        escapeCsvCell(s.numberLabel),
        statusLabel,
        escapeCsvCell(s.ticket?.participantName || '-'),
        s.ticket ? escapeCsvCell(formatCurrencyBRL(s.ticket.amount)) : '-',
      ].join(';')
    );
  }

  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const safeName = campaign.prizeName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  const link = document.createElement('a');
  link.href = url;
  link.download = `relatorio-rifa-${safeName || 'campanha'}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
