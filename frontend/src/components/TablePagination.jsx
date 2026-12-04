export function TablePagination({ meta, page, onPage, disabled = false }) {
  const pages = Math.max(1, meta?.pages || 0);
  return <nav className="my-3 flex flex-wrap items-center justify-between gap-3" aria-label="Table pagination">
    <span className="text-sm text-stone-600">{meta?.total || 0} records · Page {page} of {pages}</span>
    <div className="flex gap-2">
      <button className="btn-secondary" disabled={disabled || page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
      <button className="btn-secondary" disabled={disabled || page >= pages} onClick={() => onPage(page + 1)}>Next</button>
    </div>
  </nav>;
}
