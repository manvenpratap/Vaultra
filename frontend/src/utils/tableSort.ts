/**
 * Global delegated click-to-sort for HTML <table> elements across the app.
 * Automatically skips tables/headers that already manage sorting via React
 * (marked with aria-sort, .sortable-th, .sort-icon-active, or data-no-sort).
 */

function parseCellValue(raw: string): { num: number | null; text: string } {
  const text = raw.replace(/\s+/g, ' ').trim();
  if (!text || text === '-' || text === '—' || text === 'N/A') {
    return { num: null, text: '' };
  }
  // Extract leading/primary numeric value (handles ₹, commas, %, +, -, x, /mo, p.a., etc.)
  const cleaned = text
    .replace(/₹/g, '')
    .replace(/,/g, '')
    .replace(/(\/mo|p\.a\.|weeks?|hrs?|mo|x)$/i, '')
    .trim();
  const numMatch = cleaned.match(/^([+-]?\d+(?:\.\d+)?)\s*%?$/);
  if (numMatch) {
    const n = Number(numMatch[1]);
    if (!Number.isNaN(n)) return { num: n, text };
  }
  return { num: null, text };
}

function isActionOrGroupHeader(th: HTMLTableCellElement): boolean {
  if (th.colSpan > 1 || th.rowSpan > 1) return true;
  if (th.hasAttribute('data-no-sort')) return true;
  const label = (th.textContent || '').trim().toUpperCase();
  if (!label || label === 'ACTION' || label === 'ACTIONS') return true;
  return false;
}

function isReactManagedHeader(th: HTMLTableCellElement): boolean {
  if (th.hasAttribute('data-sort-managed')) return true;
  if (th.classList.contains('sortable-th')) return true;
  if (th.querySelector('.sort-icon-active, .sort-icon')) return true;
  // Check React fiber props for an existing onClick handler on this <th>
  const reactPropsKey = Object.keys(th).find((k) => k.startsWith('__reactProps$'));
  if (reactPropsKey && typeof (th as any)[reactPropsKey]?.onClick === 'function') {
    return true;
  }
  return false;
}

export function initGlobalTableSorting(): () => void {
  const handleClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    const th = target.closest('th') as HTMLTableCellElement | null;
    if (!th) return;

    const thead = th.closest('thead');
    const table = th.closest('table');
    if (!thead || !table) return;
    if (table.hasAttribute('data-no-sort')) return;
    if (isActionOrGroupHeader(th) || isReactManagedHeader(th)) return;

    const tbody = table.querySelector('tbody');
    if (!tbody) return;

    const rows = Array.from(tbody.querySelectorAll('tr')).filter(
      (r) => !r.querySelector('td[colspan]')
    );
    if (rows.length <= 1) return;

    // Determine column index accounting for any preceding cells in the same header row
    const headerRow = th.parentElement as HTMLTableRowElement | null;
    if (!headerRow) return;
    const colIndex = Array.from(headerRow.children).indexOf(th);
    if (colIndex < 0) return;

    const currentSort = th.getAttribute('aria-sort');
    const nextDir: 'ascending' | 'descending' =
      currentSort === 'ascending' ? 'descending' : 'ascending';

    // Clear aria-sort on sibling headers in this table
    thead.querySelectorAll('th[data-auto-sorted="true"]').forEach((sibling) => {
      if (sibling !== th) {
        sibling.removeAttribute('aria-sort');
        sibling.removeAttribute('data-auto-sorted');
      }
    });

    th.setAttribute('aria-sort', nextDir);
    th.setAttribute('data-auto-sorted', 'true');

    const sorted = [...rows].sort((rowA, rowB) => {
      const cellA = rowA.children[colIndex] as HTMLElement | undefined;
      const cellB = rowB.children[colIndex] as HTMLElement | undefined;
      const a = parseCellValue(cellA?.textContent || '');
      const b = parseCellValue(cellB?.textContent || '');

      let cmp = 0;
      if (a.num !== null && b.num !== null) {
        cmp = a.num - b.num;
      } else {
        cmp = a.text.localeCompare(b.text, undefined, { numeric: true, sensitivity: 'base' });
      }
      return nextDir === 'ascending' ? cmp : -cmp;
    });

    for (const row of sorted) {
      tbody.appendChild(row);
    }
  };

  document.addEventListener('click', handleClick);
  return () => document.removeEventListener('click', handleClick);
}
