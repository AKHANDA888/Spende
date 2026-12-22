import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && typeof parsed.error === 'string') {
          friendly = `Database access error (${parsed.operationType ?? 'operation'}): ${parsed.error}`;
        }
      } catch {
        // Plain error message
      }

      return (
        <div className="min-h-screen glass-ambient-bg text-[#181310] dark:text-[#FAF8F5] flex items-center justify-center p-6">
          <div className="max-w-md w-full glass-panel rounded-3xl p-8 space-y-4">
            <h1 className="text-2xl font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5]">
              Something paused unexpectedly
            </h1>
            <p className="text-sm text-[#52473E] dark:text-[#D6CEC5] leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center px-5 py-2.5 min-h-[44px] rounded-2xl bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:brightness-110 border border-white/20 shadow-md shadow-orange-950/25 text-white text-sm font-semibold active:scale-[0.97] transition-all cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
