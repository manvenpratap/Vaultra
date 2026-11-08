import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import './TablePagination.css';

export interface TablePaginationProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];
  className?: string;
  compact?: boolean;
}

export function TablePagination({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50, 100],
  className = '',
  compact = false,
}: TablePaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const startDisplay = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endDisplay = Math.min(currentPage * pageSize, totalItems);

  // Generate page numbers with ellipses
  const getPageNumbers = (): (number | string)[] => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    if (currentPage <= 4) {
      return [1, 2, 3, 4, 5, '...', totalPages];
    }

    if (currentPage >= totalPages - 3) {
      return [1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
    }

    return [1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages];
  };

  const pageNumbers = getPageNumbers();

  return (
    <div
      className={`table-pagination-bar ${compact ? 'compact' : ''} ${className}`}
      role="navigation"
      aria-label="Table pagination"
    >
      <div className="pagination-left">
        <div className="pagination-range-info">
          {totalItems === 0 ? (
            <span>Showing 0 of 0 entries</span>
          ) : (
            <span>
              Showing <strong className="mono">{startDisplay}</strong>–<strong className="mono">{endDisplay}</strong> of{' '}
              <strong className="mono">{totalItems}</strong> entries
            </span>
          )}
        </div>

        {onPageSizeChange && (
          <div className="pagination-page-size-picker">
            <span className="pagination-size-label">Rows per page:</span>
            <select
              className="pagination-size-select"
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              aria-label="Rows per page"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="pagination-right">
        <div className="pagination-nav-group">
          <button
            type="button"
            className="pagination-nav-btn first"
            onClick={() => onPageChange(1)}
            disabled={currentPage <= 1}
            title="First page"
            aria-label="First page"
          >
            <ChevronsLeft size={14} />
          </button>

          <button
            type="button"
            className="pagination-nav-btn prev"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage <= 1}
            title="Previous page"
            aria-label="Previous page"
          >
            <ChevronLeft size={14} />
          </button>

          <div className="pagination-page-pills">
            {pageNumbers.map((p, idx) =>
              typeof p === 'number' ? (
                <button
                  key={idx}
                  type="button"
                  className={`pagination-page-pill ${p === currentPage ? 'active' : ''}`}
                  onClick={() => onPageChange(p)}
                  aria-current={p === currentPage ? 'page' : undefined}
                  aria-label={`Page ${p}`}
                >
                  {p}
                </button>
              ) : (
                <span key={idx} className="pagination-ellipsis">
                  …
                </span>
              )
            )}
          </div>

          <button
            type="button"
            className="pagination-nav-btn next"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage >= totalPages}
            title="Next page"
            aria-label="Next page"
          >
            <ChevronRight size={14} />
          </button>

          <button
            type="button"
            className="pagination-nav-btn last"
            onClick={() => onPageChange(totalPages)}
            disabled={currentPage >= totalPages}
            title="Last page"
            aria-label="Last page"
          >
            <ChevronsRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
