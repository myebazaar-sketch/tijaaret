import type { ReactNode } from 'react';
import { PageHeader } from '@/components/ui/EmptyState';
import { company } from '@/lib/company';

/**
 * Shared shell for the legal pages (terms, privacy, returns, shipping) so all
 * four read the same and stay easy to keep in sync.
 */
export function LegalPage({
  eyebrow = 'Policies',
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <>
      <PageHeader eyebrow={eyebrow} title={title} description={description} />

      <article className="container-page max-w-3xl py-10">
        <p className="text-xs text-ink-mute">
          Last updated {company.legalUpdated} · This marketplace is operated by{' '}
          <span className="font-medium text-ink-soft">{company.legalName}</span>,{' '}
          {company.addressLine}.
        </p>

        <div className="mt-6 space-y-7 text-sm leading-relaxed text-ink-soft">{children}</div>

        <p className="mt-10 border-t border-stone-200 pt-6 text-xs text-ink-mute">
          Questions about this policy? Email{' '}
          <a href={`mailto:${company.email}`} className="font-medium text-brand-700 hover:underline">
            {company.email}
          </a>{' '}
          or call{' '}
          <a href={company.phoneHref} className="font-medium text-brand-700 hover:underline">
            {company.phoneDisplay}
          </a>
          .
        </p>
      </article>
    </>
  );
}

/** One numbered/headed block inside a policy page. */
export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-base font-bold text-ink">{title}</h2>
      <div className="mt-2 space-y-2">{children}</div>
    </section>
  );
}

/** Bulleted list with the site's spacing. */
export function LegalList({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1 pl-5">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}
