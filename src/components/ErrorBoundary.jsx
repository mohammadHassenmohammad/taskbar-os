import React from 'react';
import { Icon } from './common/Icon';

function isChunkLoadError(error) {
  const msg = String(error?.message || error || '');
  return /Failed to fetch dynamically imported module|ChunkLoadError|Loading chunk|Importing a module script failed/i.test(msg);
}

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, isChunkError: false };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error, isChunkError: isChunkLoadError(error) };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[TaskBar OS Error Boundary Caught]:', error, errorInfo);
    if (isChunkLoadError(error)) {
      const key = 'taskbar_chunk_reload_ts';
      const last = Number(sessionStorage.getItem(key) || 0);
      if (Date.now() - last > 15000) {
        sessionStorage.setItem(key, String(Date.now()));
        window.location.reload();
      }
    }
  }

  handleReset = () => {
    if (this.state.isChunkError) {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, error: null, isChunkError: false });
  };

  render() {
    if (this.state.hasError) {
      const chunkErr = this.state.isChunkError;
      return (
        <div style={{
          padding: '32px 20px',
          margin: '20px auto',
          maxWidth: 460,
          background: 'var(--bg-card)',
          borderRadius: 'var(--radius-xl)',
          border: '1px solid var(--border-default)',
          boxShadow: 'var(--shadow-lg)',
          textAlign: 'center',
          color: 'var(--text-primary)'
        }}>
          <div style={{
            width: 52, height: 52, borderRadius: '50%',
            background: chunkErr ? 'rgba(var(--accent-primary-rgb), 0.14)' : 'rgba(212, 124, 105, 0.14)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 14px', color: chunkErr ? 'var(--accent-primary)' : 'var(--status-danger)'
          }}>
            <Icon icon={chunkErr ? 'refresh-cw' : 'triangle-alert'} size={24} />
          </div>
          <h3 style={{ fontSize: 19, fontWeight: 800, marginBottom: 8, letterSpacing: '-0.4px' }}>
            {chunkErr ? 'Update Ready' : 'Something went wrong'}
          </h3>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 20, lineHeight: 1.5 }}>
            {chunkErr
              ? 'A newer version of TaskBar OS was just deployed. Reload to load the latest screen.'
              : 'We couldn\u2019t load this section. An isolated runtime exception occurred.'}
          </p>
          {!chunkErr && this.state.error && (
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
                display: 'inline-flex', alignItems: 'center', gap: 8,
                padding: '10px 20px', borderRadius: 'var(--radius-md)',
                fontWeight: 700, fontSize: 13, cursor: 'pointer'
              }}
            >
              <Icon icon="refresh-cw" size={14} /> {chunkErr ? 'Reload App' : 'Retry Section'}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
