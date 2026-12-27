import { Component, type ReactNode } from 'react';
import { EmptyState } from './EmptyState';
import { primaryButton } from './styles';

/** Also catches lazy pages that fail to load, e.g. after a new version is deployed. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="p-6">
        <EmptyState
          title="This page could not be shown"
          description="Reload to try again. If it keeps happening, contact the placement office."
          action={
            <button type="button" className={primaryButton} onClick={() => window.location.reload()}>
              Reload
            </button>
          }
        />
      </div>
    );
  }
}
