export function DataTable({ columns, rows, empty = 'No records found' }) {
  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y-line text-sm">
          <thead className="bg-lavender text-left text-sm text-brand-purple">
            <tr>
              {columns.map((column) => (
                <th key={column.key} className="whitespace-nowrap px-4 py-3 font-bold">
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line bg-white">
            {rows?.length ? (
              rows.map((row, index) => (
                <tr key={row.id || index} className="transition-colors hover:bg-brand-50/60">
                  {columns.map((column) => (
                    <td key={column.key} className="whitespace-nowrap px-4 py-3 font-medium text-ink">
                      {column.render ? column.render(row) : row[column.key]}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={columns.length} className="px-4 py-8 text-center text-stone-500">
                  {empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
