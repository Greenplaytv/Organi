import { KeyRound, LogOut, ShieldCheck, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { AdminSession } from '../types';

interface SettingsModalProps {
  adminSession: AdminSession;
  firebaseEmail: string | null;
  onClose: () => void;
  onSessionUpdated: (session: AdminSession) => void;
  onLogoutAll: () => void;
}

export function SettingsModal({
  adminSession,
  firebaseEmail,
  onClose,
  onSessionUpdated,
  onLogoutAll,
}: SettingsModalProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (newPassword.length < 4) {
      setError('A nova senha deve ter pelo menos 4 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('A confirmação da nova senha não confere.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminSession.token}`,
        },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      interface ChangePasswordResponse {
        ok?: boolean;
        token?: string;
        expiresAt?: number;
        username?: string;
        error?: string;
      }
      const text = await res.text();
      let data: ChangePasswordResponse | null = null;
      try {
        data = text ? (JSON.parse(text) as ChangePasswordResponse) : null;
      } catch {
        data = null;
      }

      if (!res.ok || !data?.token || !data.expiresAt || !data.username) {
        setError(data?.error || 'Não foi possível alterar a senha.');
        return;
      }

      onSessionUpdated({
        token: data.token,
        expiresAt: data.expiresAt,
        username: data.username,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccess('Senha administrativa alterada com sucesso!');
    } catch {
      setError('Erro de conexão ao alterar a senha.');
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
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden" />

        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xl font-bold text-slate-900 font-display">
              Conta e Segurança
            </h3>
            <p className="text-xs text-slate-500">
              Usuário: {adminSession.username}
              {firebaseEmail ? ` · Nuvem: ${firebaseEmail}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar configurações"
            className="w-10 h-10 rounded-xl hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleChangePassword} className="space-y-3.5">
          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-emerald-600" />
            Alterar senha do administrador
          </h4>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}
          {success && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-sm text-emerald-800 font-medium">
              {success}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Senha atual
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Nova senha (mínimo 4 caracteres)
            </label>
            <input
              type="password"
              required
              minLength={4}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Confirmar nova senha
            </label>
            <input
              type="password"
              required
              minLength={4}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            {saving ? 'Salvando...' : 'Atualizar senha'}
          </button>
        </form>

        <div className="pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onLogoutAll}
            className="w-full h-11 rounded-xl border border-red-300 text-red-700 hover:bg-red-50 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sair do sistema
          </button>
        </div>
      </div>
    </div>
  );
}
