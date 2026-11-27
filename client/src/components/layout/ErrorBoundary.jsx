import { Component } from 'react';
import { useRouteError, Link } from 'react-router-dom';
import { Bug, RefreshCw } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState.jsx';
import { Button } from '@/components/ui/Button.jsx';

function ErrorView({ error, onReset }) {
  return (
    <div className="mx-auto max-w-xl py-10">
      <EmptyState
        icon={Bug}
        title="Something broke on this screen"
        description={String(error?.message || error || 'Unknown error')}
        action={
          <>
            <Button icon={RefreshCw} onClick={() => (onReset ? onReset() : window.location.reload())}>
              Reload
            </Button>
            <Button as={Link} to="/" variant="ghost">
              Dashboard
            </Button>
          </>
        }
      />
      {error?.stack && (
        <pre className="mt-4 max-h-60 overflow-auto rounded-xl border border-border bg-surface p-4 font-mono text-[11px] leading-relaxed text-fg-subtle">
          {error.stack}
        </pre>
      )}
    </div>
  );
}

/** Route-level error element (react-router). */
export function RouteError() {
  const error = useRouteError();
  console.error(error);
  return <ErrorView error={error} />;
}

/** Component-level boundary (e.g. around the drawer). */
export class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    console.error(error);
  }
  render() {
    if (this.state.error) {
      return this.props.fallback ? this.props.fallback(this.state.error, () => this.setState({ error: null })) : <ErrorView error={this.state.error} onReset={() => this.setState({ error: null })} />;
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
