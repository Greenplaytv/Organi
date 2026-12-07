import { Component, type ErrorInfo, type ReactNode } from 'react';
import { firebaseConfig, signOutFirebase } from '../firebase';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
  isQuotaError: boolean;
  isPermissionError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
    isQuotaError: false,
    isPermissionError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    const raw = error?.message || 'Erro inesperado no aplicativo.';
    let parsedError = raw;
    try {
      const json = JSON.parse(raw) as { error?: string };
      if (json.error) parsedError = json.error;
    } catch {
      // plain string error
    }
    const lower = parsedError.toLowerCase();
    return {
      hasError: true,
      errorMessage: parsedError,
      isQuotaError: lower.includes('quota exceeded'),
      isPermissionError:
        lower.includes('missing or insufficient permissions') ||
        lower.includes('permission-denied'),
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, errorInfo);
  }

  private handleSwitchGoogleAccount = async (): Promise<void> => {
    try {
      await signOutFirebase();
    } finally {
      window.location.reload();
    }
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      const upgradeUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;

      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            <h1 className="text-xl font-bold text-slate-900">
              {this.state.isQuotaError
                ? 'Limite diário do banco de dados atingido'
                : this.state.isPermissionError
                  ? 'Acesso ao Firestore não autorizado'
                  : 'Ocorreu um erro inesperado'}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {this.state.isQuotaError
                ? 'A cota gratuita diária do Firestore foi excedida hoje. A cota é renovada diariamente à meia-noite (horário do Pacífico).'
                : this.state.isPermissionError
                  ? 'Verifique se a conta Google conectada é a conta administradora autorizada nas regras de segurança.'
                  : this.state.errorMessage}
            </p>
            {this.state.isQuotaError && (
              <a
                href={upgradeUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center w-full h-11 px-4 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors"
              >
                Abrir painel do Firestore
              </a>
            )}
            {this.state.isPermissionError && (
              <button
                type="button"
                onClick={this.handleSwitchGoogleAccount}
                className="w-full h-11 px-4 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors cursor-pointer"
              >
                Trocar conta Google
              </button>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full h-11 px-4 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Recarregar aplicativo
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
