import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  fallbackLabel?: string;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[qagent] Boundary caught error:', error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#05080D] p-6">
        <div className="cmd-card max-w-md p-6 text-center space-y-3">
          <AlertTriangle className="mx-auto h-7 w-7 text-classical" />
          <div className="text-sm font-semibold text-white">
            {this.props.fallbackLabel ?? 'Subsystem Recovery Required'}
          </div>
          <p className="num text-xs text-dim break-words">{this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="inline-flex items-center gap-1.5 rounded bg-accent px-3.5 py-1.5 text-xs font-bold text-bg hover:brightness-110"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Recover Viewport
          </button>
        </div>
      </div>
    );
  }
}
