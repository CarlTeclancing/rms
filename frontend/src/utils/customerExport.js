export function csvText(columns, rows) {
  const cell = value => {
    let text = String(value ?? '');
    if (/^[\s]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  };
  return '\uFEFF' + [columns.map(([label]) => cell(label)).join(','), ...rows.map(row => columns.map(([, read]) => cell(read(row))).join(','))].join('\r\n');
}

export async function fetchAllRows(request) {
  const rows = [];
  let page = 1;
  let pages = 1;
  do {
    const { data } = await request({ page, limit: 100 });
    rows.push(...data.items);
    pages = data.meta.pages;
    page += 1;
  } while (page <= pages);
  return rows;
}

export function downloadCsv(filename, columns, rows) {
  const url = URL.createObjectURL(new Blob([csvText(columns, rows)], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
