import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[Vaultra ErrorBoundary] Uncaught render exception:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }
      return (
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '360px',
          padding: '40px 24px',
          margin: '24px',
          background: 'var(--color-paper-2, #181d28)',
          border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
          borderRadius: '14px',
          textAlign: 'center'
        }}>
          <AlertTriangle size={36} color="var(--loss-red, #fb7185)" style={{ marginBottom: '16px' }} />
          <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary, #fff)', marginBottom: '8px' }}>
            Workstation Render Exception
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary, #94a3b8)', maxWidth: '480px', marginBottom: '20px' }}>
            {this.state.error?.message || "An unexpected error occurred while rendering this module."}
          </p>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              this.setState({ hasError: false, error: null });
              window.location.reload();
            }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '8px 16px', fontSize: '13px' }}
          >
            <RefreshCw size={14} /> Reload Module
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
