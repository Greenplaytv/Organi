import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck, Ticket, UserCheck } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AdminSession } from '../types';
import { signInFirebaseWithGoogle } from '../firebase';

interface LoginScreenProps {
  adminSession: AdminSession | null;
  firebaseUser: User | null;
  firebaseAuthReady: boolean;
  onAdminAuthenticated: (session: AdminSession) => void;
  onAdminLogout: () => void;
}

export function LoginScreen({
  adminSession,
  firebaseUser,
  firebaseAuthReady,
  onAdminAuthenticated,
  onAdminLogout,
}: LoginScreenProps) {
  const [initialized, setInitialized] = useState<boolean | null>(null);
  const [username, setUsername] = useState('ADMRIFA');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function checkStatus() {
      try {
        const res = await fetch('/api/auth/status');
        if (!res.ok) throw new Error('Falha ao consultar servidor.');
        const data = (await res.json()) as { initialized: boolean; usernameHint?: string };
        if (active) {
          setInitialized(data.initialized);
          if (data.usernameHint) {
            setUsername(data.usernameHint);
          }
        }
      } catch {
        if (active) {
          setInitialized(true);
          setError('Não foi possível conectar ao servidor de autenticação.');
        }
      }
    }
    void checkStatus();
    return () => {
      active = false;
    };
  }, []);

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json()) as {
        token?: string;
        username?: string;
        expiresAt?: number;
        error?: string;
      };
      if (!res.ok || !data.token || !data.username || !data.expiresAt) {
        setError(data.error || 'Usuário ou senha inválidos.');
        return;
      }
      onAdminAuthenticated({
        token: data.token,
        username: data.username,
        expiresAt: data.expiresAt,
      });
      setPassword('');
    } catch {
      setError('Erro de conexão ao verificar suas credenciais.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSetupSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (password.length < 4) {
      setError('A senha deve ter pelo menos 4 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setError('A confirmação da senha não confere.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, confirmPassword }),
      });
      const data = (await res.json()) as {
        token?: string;
        username?: string;
        expiresAt?: number;
        error?: string;
      };
      if (!res.ok || !data.token || !data.username || !data.expiresAt) {
        setError(data.error || 'Não foi possível concluir a configuração inicial.');
        return;
      }
      setInitialized(true);
      onAdminAuthenticated({
        token: data.token,
        username: data.username,
        expiresAt: data.expiresAt,
      });
      setPassword('');
      setConfirmPassword('');
    } catch {
      setError('Erro de conexão ao salvar a configuração inicial.');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleConnect() {
    setError('');
    setGoogleLoading(true);
    try {
      await signInFirebaseWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-closed-by-user')) {
        setError('A janela do Google foi fechada antes de concluir a conexão.');
      } else {
        setError('Não foi possível conectar ao Firebase com esta conta Google.');
      }
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center px-4 py-8">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
            <Ticket className="w-7 h-7" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 font-display">
            RIFA FÁCIL
          </h1>
          <p className="text-sm text-slate-600">
            Painel exclusivo do administrador para controle de rifas e pagamentos
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
          {initialized === null ? (
            <div className="py-10 text-center space-y-3">
              <div className="w-8 h-8 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-sm text-slate-500">Verificando acesso administrativo...</p>
            </div>
          ) : !adminSession ? (
            initialized ? (
              <form onSubmit={handleLoginSubmit} className="space-y-5">
                <div className="space-y-1">
                  <h2 className="text-xl font-bold text-slate-900">Entrar no sistema</h2>
                  <p className="text-sm text-slate-500">
                    Informe seu usuário e senha administrativa.
                  </p>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700"
                  >
                    {error}
                  </div>
                )}

                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="admin-username"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Usuário
                    </label>
                    <input
                      id="admin-username"
                      type="text"
                      autoComplete="username"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value.toUpperCase())}
                      placeholder="ADMRIFA"
                      className="w-full h-12 px-4 rounded-xl border border-slate-300 bg-white text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-password"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Senha
                    </label>
                    <div className="relative">
                      <input
                        id="admin-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Digite sua senha"
                        className="w-full h-12 pl-4 pr-12 rounded-xl border border-slate-300 bg-white text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                        className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-slate-500 hover:text-slate-800 rounded-lg"
                      >
                        {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-semibold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  {loading ? 'Validando...' : 'Entrar no painel'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleSetupSubmit} className="space-y-5">
                <div className="space-y-1">
                  <h2 className="text-xl font-bold text-slate-900">Primeiro acesso</h2>
                  <p className="text-sm text-slate-600">
                    Defina a senha inicial do administrador para proteger o sistema com criptografia no servidor.
                  </p>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700"
                  >
                    {error}
                  </div>
                )}

                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="setup-username"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Usuário administrador
                    </label>
                    <input
                      id="setup-username"
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value.toUpperCase())}
                      placeholder="ADMRIFA"
                      className="w-full h-12 px-4 rounded-xl border border-slate-300 bg-white text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="setup-password"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Senha inicial (ex: RIFA ou outra de sua preferência)
                    </label>
                    <div className="relative">
                      <input
                        id="setup-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={4}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Mínimo 4 caracteres"
                        className="w-full h-12 pl-4 pr-12 rounded-xl border border-slate-300 bg-white text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                        className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-slate-500 hover:text-slate-800 rounded-lg"
                      >
                        {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="setup-confirm"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Confirmar senha inicial
                    </label>
                    <input
                      id="setup-confirm"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={4}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repita a senha"
                      className="w-full h-12 px-4 rounded-xl border border-slate-300 bg-white text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-5 h-5" />
                  {loading ? 'Salvando acesso...' : 'Salvar e entrar'}
                </button>
              </form>
            )
          ) : (
            <div className="space-y-5">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-slate-900">
                    Conectar Banco de Dados
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Sessão de <span className="font-semibold text-slate-900">{adminSession.username}</span> verificada. Conecte sua conta Google administradora para sincronizar os dados no Firebase Firestore com segurança.
                  </p>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700"
                >
                  {error}
                </div>
              )}

              {!firebaseAuthReady ? (
                <div className="py-4 text-center text-sm text-slate-500">
                  Verificando conexão com Firebase...
                </div>
              ) : !firebaseUser ? (
                <button
                  type="button"
                  onClick={handleGoogleConnect}
                  disabled={googleLoading}
                  className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {googleLoading ? 'Conectando...' : 'Conectar com Google'}
                </button>
              ) : null}

              <button
                type="button"
                onClick={onAdminLogout}
                className="w-full h-11 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 font-medium text-sm transition-colors cursor-pointer"
              >
                Voltar para tela de login
              </button>
            </div>
          )}
        </div>

        <p className="text-center text-xs text-slate-500">
          Área restrita. Nenhuma página pública ou venda direta está habilitada.
        </p>
      </div>
    </div>
  );
}
