import React from 'react';
import { Icon } from './common/Icon';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[Fitness OS Error Boundary Caught]:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          padding: '40px 24px',
          margin: '20px auto',
          maxWidth: 480,
          background: 'var(--bg-card)',
          borderRadius: 'var(--radius-xl)',
          border: '1px solid var(--border-default)',
          boxShadow: 'var(--shadow-lg)',
          textAlign: 'center',
          color: 'var(--text-primary)'
        }}>
          <div style={{
            width: 56, height: 56, borderRadius: '50%',
            background: 'rgba(212, 124, 105, 0.14)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 16px', color: 'var(--status-danger)'
          }}>
            <Icon icon="triangle-alert" size={28} />
          </div>
          <h3 style={{ fontSize: 20, fontWeight: 900, marginBottom: 8, letterSpacing: '-0.5px' }}>
            Something went wrong
          </h3>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: this.state.error ? 12 : 24, lineHeight: 1.5 }}>
            We couldn&apos;t load this section. An isolated runtime exception occurred.
          </p>
          {this.state.error && (
            <div style={{
              fontSize: 11,
              color: 'var(--status-danger)',
              background: 'rgba(212, 124, 105, 0.08)',
              border: '1px solid rgba(212, 124, 105, 0.25)',
              padding: '8px 12px',
              borderRadius: 'var(--radius-sm)',
              margin: '0 auto 20px',
              maxWidth: 420,
              wordBreak: 'break-word',
              fontFamily: 'var(--font-mono)',
              textAlign: 'left'
            }}>
              {this.state.error.message || String(this.state.error)}
            </div>
          )}
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
            <button
              onClick={this.handleReset}
              className="btn btn-primary"
              style={{
                display: 'flex', alignItems: 'center', gap: 8,
                padding: '10px 20px', borderRadius: 'var(--radius-md)',
                fontWeight: 800, fontSize: 13, cursor: 'pointer'
              }}
            >
              <Icon icon="refresh-cw" size={14} /> Retry Section
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
