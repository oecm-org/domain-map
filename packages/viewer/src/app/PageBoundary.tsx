import { Component, type ErrorInfo, type ReactNode } from 'react';
import { buildHash, useRoute } from './router.ts';

/**
 * Whether an error says that a part of the viewer could not be loaded. That happens when a new
 * version was published after the tab was opened: the files of the old build are gone.
 */
export function isMissingPart(error: unknown): boolean {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /dynamically imported module|importing a module script failed|unable to preload|failed to fetch|chunkloaderror/i.test(
    text,
  );
}

interface Props {
  children: ReactNode;
  /** The address the children show; another address tries again. */
  address: string;
}

interface State {
  error?: unknown;
  address: string;
}

/**
 * Shows what went wrong in place of a page that failed to load or to draw, instead of leaving
 * the window blank, and tries again when the reader goes to another address.
 */
export class PageBoundary extends Component<Props, State> {
  override state: State = { address: this.props.address };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.address === state.address ? null : { address: props.address, error: undefined };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error(error, info.componentStack);
  }

  override render(): ReactNode {
    if (this.state.error === undefined) return this.props.children;
    return <PageError error={this.state.error} />;
  }
}

function PageError({ error }: { error: unknown }) {
  const route = useRoute();
  const missing = isMissingPart(error);
  return (
    <section className="page-error" role="alert" aria-labelledby="page-error-title">
      <h1 id="page-error-title">This page could not be shown</h1>
      {missing ? (
        <p>
          A newer version of the viewer was published after this tab was opened, and a part this
          page needs is no longer there. Reload to get the new version; the address keeps your
          place.
        </p>
      ) : (
        <>
          <p>
            Something went wrong while drawing it. Another view (right-click the drawing), another
            page or a reload may help.
          </p>
          <pre>{error instanceof Error ? error.message : String(error)}</pre>
        </>
      )}
      <p className="actions">
        <button type="button" onClick={() => window.location.reload()}>
          Reload
        </button>{' '}
        <a href={buildHash(['home'], route.params)}>Go to the home page</a>
      </p>
    </section>
  );
}
