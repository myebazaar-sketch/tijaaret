'use client';

import { calculateSeoScore, type SeoScoreInput } from '@/lib/seo-score';

/** Live 0-100 SEO guidance card shown in the product form sidebar. */
export function SeoScoreCard(props: SeoScoreInput) {
  const result = calculateSeoScore(props);

  return (
    <section className="card p-6">
      <h2 className="text-base font-bold text-ink">SEO score</h2>

      <div className="mt-3 flex items-baseline gap-2">
        <span className="text-2xl font-bold text-ink">{result.score}</span>
        <span className="text-sm text-ink-mute">/100</span>
        <span
          className={`ml-auto text-xs font-semibold ${
            result.score >= 80
              ? 'text-brand-700'
              : result.score >= 50
                ? 'text-gold-700'
                : 'text-red-600'
          }`}
        >
          {result.label}
        </span>
      </div>

      <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-100">
        <div
          className="h-full rounded-full bg-brand-600 transition-all duration-300"
          style={{ width: `${result.score}%` }}
        />
      </div>

      <p className="mt-2 text-xs leading-relaxed text-ink-mute">{result.hint}</p>

      <ul className="mt-3 space-y-1.5 text-xs">
        {result.checks.map((check) => {
          const done = check.earned > 0;
          return (
            <li key={check.label} className="flex items-start gap-2">
              <span
                aria-hidden
                className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full text-[10px] font-bold ${
                  done ? 'bg-brand-100 text-brand-800' : 'bg-stone-100 text-stone-400'
                }`}
              >
                {done ? '✓' : '·'}
              </span>
              <span className={done ? 'text-ink-soft' : 'text-ink-mute'}>{check.label}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
