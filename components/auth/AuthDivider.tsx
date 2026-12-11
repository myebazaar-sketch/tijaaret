/** "OR" rule used between passwordless login and Google sign-in. */
export function AuthDivider() {
  return (
    <div className="my-6 flex items-center gap-3" role="separator" aria-label="or">
      <span className="h-px flex-1 bg-stone-200" aria-hidden />
      <span className="text-xs font-semibold uppercase tracking-wider text-ink-mute">OR</span>
      <span className="h-px flex-1 bg-stone-200" aria-hidden />
    </div>
  );
}
