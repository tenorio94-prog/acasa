import { Component, type ErrorInfo, type ReactNode } from 'react';

interface WebGLErrorBoundaryProps {
  children: ReactNode;
  onReset?: () => void;
}

interface WebGLErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class WebGLErrorBoundary extends Component<
  WebGLErrorBoundaryProps,
  WebGLErrorBoundaryState
> {
  public state: WebGLErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): WebGLErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Falha ao inicializar o renderizador 3D.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('WebGL ErrorBoundary:', error, info.componentStack);
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onReset?.();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex h-full w-full items-center justify-center bg-[#141821] p-6 text-center"
        >
          <div className="max-w-md space-y-3 rounded-xl border border-white/12 bg-[#1a202c] p-6 shadow-xl">
            <h2
              className="text-base font-semibold text-[#f4f2ee]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Maquete 3D temporariamente indisponível
            </h2>
            <p className="text-xs leading-relaxed text-[#a9b2c4]">
              Não foi possível renderizar o cenário WebGL neste navegador. O painel
              do espectador (Feed, Morador e Diretor) continua ativo normalmente.
            </p>
            {this.state.errorMessage && (
              <p className="rounded bg-[#11151d] px-3 py-2 font-mono text-[11px] text-rose-300">
                {this.state.errorMessage}
              </p>
            )}
            <button
              type="button"
              onClick={this.handleRetry}
              className="mt-1 rounded-lg bg-[#e59a3c] px-4 py-2 text-xs font-semibold text-[#111318] transition-colors hover:bg-[#efab52]"
            >
              Recarregar visualização 3D
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
