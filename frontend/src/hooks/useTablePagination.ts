import { useState, useMemo, useEffect } from 'react';

export function useTablePagination<T>(
  items: T[],
  initialPageSize: number = 10,
  initialPage: number = 1
) {
  const [currentPage, setCurrentPage] = useState<number>(initialPage);
  const [pageSize, setPageSize] = useState<number>(initialPageSize);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  // Reset or clamp currentPage if items or pageSize change
  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    } else if (currentPage < 1) {
      setCurrentPage(1);
    }
  }, [totalItems, pageSize, totalPages, currentPage]);

  const startIndex = totalItems === 0 ? 0 : (currentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);

  const paginatedItems = useMemo(() => {
    if (totalItems === 0) return [];
    return items.slice(startIndex, endIndex);
  }, [items, startIndex, endIndex, totalItems]);

  const handlePageSizeChange = (newSize: number) => {
    setPageSize(newSize);
    setCurrentPage(1);
  };

  return {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize: handlePageSizeChange,
    totalPages,
    totalItems,
    startIndex,
    endIndex,
    paginatedItems,
  };
}

export function useTableSort<T>(
  items: T[],
  accessors: Record<string, (item: T) => string | number | null | undefined>,
  defaultCol: string = '',
  defaultAsc: boolean = false
) {
  const [sortCol, setSortCol] = useState<string>(defaultCol);
  const [sortAsc, setSortAsc] = useState<boolean>(defaultAsc);

  const handleSort = (col: string) => {
    if (sortCol === col) {
      setSortAsc((prev) => !prev);
    } else {
      setSortCol(col);
      setSortAsc(false);
    }
  };

  const sortedItems = useMemo(() => {
    if (!sortCol || !accessors[sortCol]) return items;
    const getVal = accessors[sortCol];
    return [...items].sort((a, b) => {
      const va = getVal(a);
      const vb = getVal(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      const cmp =
        typeof va === 'number' && typeof vb === 'number'
          ? va - vb
          : String(va).localeCompare(String(vb), undefined, { numeric: true, sensitivity: 'base' });
      return sortAsc ? cmp : -cmp;
    });
  }, [items, sortCol, sortAsc, accessors]);

  return { sortCol, sortAsc, handleSort, sortedItems };
}
