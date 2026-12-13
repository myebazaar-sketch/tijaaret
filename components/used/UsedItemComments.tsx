import Link from 'next/link';
import { CommentForm } from '@/components/used/CommentForm';
import type { ProductComment } from '@/lib/types';

function formatDate(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * Comment thread of a used listing. Read by everyone, posted by signed-in
 * buyers (the server action re-checks both rules).
 */
export function UsedItemComments({
  productId,
  comments,
  signedIn,
  loginHref,
}: {
  productId: string;
  comments: ProductComment[];
  signedIn: boolean;
  loginHref: string;
}) {
  return (
    <section id="comments" className="mt-12 border-t border-stone-200 pt-8">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-lg font-bold text-ink">Questions &amp; comments</h2>
        <span className="text-xs text-ink-mute">
          {comments.length} {comments.length === 1 ? 'comment' : 'comments'}
        </span>
      </div>
      <p className="mt-1 text-sm text-ink-mute">
        This is a used item, so there is no checkout. Ask the seller here or call them after
        revealing the contact details.
      </p>

      {signedIn ? (
        <CommentForm productId={productId} />
      ) : (
        <p className="mt-4 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-5 text-center text-sm text-ink-mute">
          <Link href={loginHref} className="font-semibold text-brand-700 hover:underline">
            Log in
          </Link>{' '}
          to ask the seller a question.
        </p>
      )}

      {comments.length === 0 ? (
        <p className="mt-6 text-sm text-ink-mute">No comments yet — be the first to ask.</p>
      ) : (
        <ul className="mt-6 space-y-4">
          {comments.map((comment) => (
            <li key={comment.id} className="rounded-xl border border-stone-200 bg-white p-4">
              <div className="flex items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-100 text-xs font-bold text-brand-800">
                  {comment.author_name.charAt(0).toUpperCase()}
                </span>
                <div>
                  <p className="text-sm font-semibold text-ink">{comment.author_name}</p>
                  <p className="text-xs text-ink-mute">{formatDate(comment.created_at)}</p>
                </div>
              </div>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-soft">
                {comment.body}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
