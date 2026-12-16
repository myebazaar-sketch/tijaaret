/**
 * Instant skeleton while the product page data loads (ISR regenerates on
 * demand). Makes product clicks feel immediate instead of waiting for the
 * server render.
 */
export default function ProductLoading() {
  return (
    <div className="container-page animate-pulse py-8" aria-busy="true" aria-label="Loading product">
      <div className="mb-6 flex items-center gap-2">
        <div className="h-3 w-10 rounded bg-stone-200" />
        <div className="h-3 w-3 rounded bg-stone-200" />
        <div className="h-3 w-16 rounded bg-stone-200" />
        <div className="h-3 w-3 rounded bg-stone-200" />
        <div className="h-3 w-28 rounded bg-stone-200" />
      </div>

      <div className="grid gap-10 lg:grid-cols-2">
        {/* Gallery */}
        <div>
          <div className="aspect-square w-full rounded-2xl border border-stone-200 bg-stone-100" />
          <div className="mt-3 flex gap-2">
            {[0, 1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-16 w-16 rounded-lg border border-stone-200 bg-stone-100"
              />
            ))}
          </div>
        </div>

        {/* Details */}
        <div>
          <div className="flex items-center gap-2">
            <div className="h-4 w-28 rounded bg-stone-200" />
            <div className="h-5 w-24 rounded-full bg-stone-100" />
          </div>
          <div className="mt-3 h-8 w-full max-w-md rounded bg-stone-200" />
          <div className="mt-2 h-8 w-2/3 rounded bg-stone-200" />
          <div className="mt-4 h-4 w-32 rounded bg-stone-100" />
          <div className="mt-6 flex items-baseline gap-3">
            <div className="h-9 w-28 rounded bg-stone-200" />
            <div className="h-5 w-16 rounded bg-stone-100" />
          </div>
          <div className="mt-6 h-4 w-24 rounded bg-stone-100" />
          <div className="mt-8 flex flex-wrap gap-3">
            <div className="h-11 w-32 rounded-lg bg-stone-100" />
            <div className="h-11 w-36 rounded-lg bg-stone-200" />
            <div className="h-11 w-28 rounded-lg bg-stone-100" />
          </div>
          <div className="mt-6 h-4 w-full rounded bg-stone-100" />
          <div className="mt-2 h-4 w-5/6 rounded bg-stone-100" />
        </div>
      </div>

      <p className="sr-only">Loading product details…</p>
    </div>
  );
}
