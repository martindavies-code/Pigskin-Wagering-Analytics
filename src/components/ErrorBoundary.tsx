import React from 'react';

interface State {
  failed: boolean;
}

/** Last-resort catch so a rendering bug shows a message and a reload button, not a blank page. */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" style={{ maxWidth: '32rem', margin: '4rem auto', padding: '0 1rem' }}>
        <h1 style={{ fontFamily: 'var(--font-serif, serif)' }}>Something went wrong</h1>
        <p>The dashboard hit an unexpected error. Reloading usually fixes it.</p>
        <button type="button" className="seg-btn" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    );
  }
}
