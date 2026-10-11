import { useHref } from '../components/links.tsx';

export function NotFound({ what }: { what: string }) {
  const href = useHref();
  return (
    <section className="view-header">
      <h1>Not found</h1>
      <p>This dataset has no {what}.</p>
      <a href={href([])}>Back to the overview</a>
    </section>
  );
}
