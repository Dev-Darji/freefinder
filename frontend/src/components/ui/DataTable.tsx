import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { platform } from '@/platform';
import { Button } from './Button';
import { Checkbox } from './CheckboxSwitchSlider';
import { Pagination } from './Pagination';
import { TableSkeleton } from './States';

export interface DataTableColumn<T> {
  id: string;
  header: string;
  accessor?: (row: T) => string | number;
  cell: (row: T) => ReactNode;
  sortable?: boolean;
  hideable?: boolean;
  defaultHidden?: boolean;
  align?: 'left' | 'right' | 'center';
  minWidthClass?: string;
}

export interface DataTableProps<T> {
  rows: readonly T[];
  columns: ReadonlyArray<DataTableColumn<T>>;
  getRowId: (row: T) => string;
  loading?: boolean;
  emptyState?: ReactNode;
  selectable?: boolean;
  selectedIds?: ReadonlySet<string>;
  onSelectionChange?: (next: Set<string>) => void;
  totalMatchingCount?: number;
  onSelectAllMatching?: () => void;
  allMatchingSelected?: boolean;
  onRowClick?: (row: T) => void;
  page?: number;
  pageSize?: number;
  onPageChange?: (page: number) => void;
  showColumnToggle?: boolean;
  bulkActionsBar?: ReactNode;
  stickyHeader?: boolean;
  className?: string;
}

export function DataTable<T>({
  rows,
  columns,
  getRowId,
  loading = false,
  emptyState,
  selectable = false,
  selectedIds,
  onSelectionChange,
  totalMatchingCount,
  onSelectAllMatching,
  allMatchingSelected = false,
  onRowClick,
  page = 1,
  pageSize = 10,
  onPageChange,
  showColumnToggle = true,
  bulkActionsBar,
  stickyHeader = true,
  className,
}: DataTableProps<T>) {
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const colMenuRef = useRef<HTMLDivElement | null>(null);
  const [hiddenColumns, setHiddenColumns] = useState<Set<string>>(
    () => new Set(columns.filter((c) => c.defaultHidden).map((c) => c.id)),
  );

  useEffect(() => {
    if (!colMenuOpen) return;
    return platform.dom.subscribePointerDown((target) => {
      if (colMenuRef.current && target instanceof Node && !colMenuRef.current.contains(target)) {
        setColMenuOpen(false);
      }
    });
  }, [colMenuOpen]);

  const visibleColumns = useMemo(
    () => columns.filter((col) => !hiddenColumns.has(col.id)),
    [columns, hiddenColumns],
  );

  const sortedRows = useMemo(() => {
    if (!sortCol) return rows;
    const col = columns.find((c) => c.id === sortCol);
    if (!col?.accessor) return rows;
    const accessor = col.accessor;
    return [...rows].sort((a, b) => {
      const av = accessor(a);
      const bv = accessor(b);
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av;
      }
      return sortDir === 'asc'
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
  }, [rows, columns, sortCol, sortDir]);

  const paginatedRows = useMemo(() => {
    if (!onPageChange) return sortedRows;
    const start = (page - 1) * pageSize;
    return sortedRows.slice(start, start + pageSize);
  }, [sortedRows, onPageChange, page, pageSize]);

  const pageRowIds = useMemo(() => paginatedRows.map(getRowId), [paginatedRows, getRowId]);
  const selectedOnPageCount = pageRowIds.filter((id) => selectedIds?.has(id)).length;
  const allOnPageSelected = pageRowIds.length > 0 && selectedOnPageCount === pageRowIds.length;
  const someOnPageSelected = selectedOnPageCount > 0 && !allOnPageSelected;

  const toggleSort = (colId: string) => {
    if (sortCol === colId) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(colId);
      setSortDir('asc');
    }
  };

  const togglePageSelection = (checked: boolean) => {
    if (!onSelectionChange) return;
    const next = new Set(selectedIds ?? []);
    for (const id of pageRowIds) {
      if (checked) next.add(id);
      else next.delete(id);
    }
    onSelectionChange(next);
  };

  const toggleRowSelection = (id: string, checked: boolean) => {
    if (!onSelectionChange) return;
    const next = new Set(selectedIds ?? []);
    if (checked) next.add(id);
    else next.delete(id);
    onSelectionChange(next);
  };

  const toggleColVisibility = (colId: string) => {
    setHiddenColumns((prev) => {
      const next = new Set(prev);
      if (next.has(colId)) next.delete(colId);
      else next.add(colId);
      return next;
    });
  };

  if (loading) {
    return <TableSkeleton rows={Math.min(pageSize, 6)} cols={Math.min(columns.length, 6)} />;
  }

  if (rows.length === 0 && emptyState) {
    return <>{emptyState}</>;
  }

  const hideableCols = columns.filter((c) => c.hideable !== false);

  return (
    <div className={cn('space-y-3', className)}>
      {showColumnToggle && hideableCols.length > 0 && (
        <div className="hidden sm:flex items-center justify-end">
          <div className="relative" ref={colMenuRef}>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Columns3 className="h-3.5 w-3.5" />}
              onClick={() => setColMenuOpen((prev) => !prev)}
            >
              Columns
            </Button>
            {colMenuOpen && (
              <div className="absolute right-0 z-30 mt-1.5 w-52 rounded-xl border border-border bg-surface p-2 shadow-popover">
                <p className="px-2 py-1 text-xs font-semibold text-text-muted">Toggle columns</p>
                <div className="mt-1 space-y-1">
                  {hideableCols.map((col) => (
                    <div key={col.id} className="rounded-lg px-2 py-1 hover:bg-surface-subtle">
                      <Checkbox
                        checked={!hiddenColumns.has(col.id)}
                        onChange={() => toggleColVisibility(col.id)}
                        label={col.header}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {selectable &&
        allOnPageSelected &&
        totalMatchingCount !== undefined &&
        totalMatchingCount > paginatedRows.length &&
        !allMatchingSelected &&
        onSelectAllMatching && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-status-indigo-border bg-primary-soft px-4 py-2 text-xs text-text">
            <span>
              All <strong>{paginatedRows.length}</strong> leads on this page are selected.
            </span>
            <button
              type="button"
              onClick={onSelectAllMatching}
              className="font-semibold text-primary hover:underline min-h-[36px]"
            >
              Select all {totalMatchingCount} matching filter
            </button>
          </div>
        )}

      {/* Mobile Stacked Card List (<640px) */}
      <div className="space-y-3 sm:hidden">
        {selectable && paginatedRows.length > 0 && (
          <div className="flex items-center justify-between rounded-xl border border-border bg-surface px-3.5 py-2.5">
            <Checkbox
              checked={allOnPageSelected}
              indeterminate={someOnPageSelected}
              onChange={togglePageSelection}
              label={`Select all on page (${paginatedRows.length})`}
            />
          </div>
        )}
        {paginatedRows.map((row) => {
          const rowId = getRowId(row);
          const isSelected = Boolean(selectedIds?.has(rowId));
          const primaryCol = visibleColumns[0];
          const detailCols = visibleColumns.slice(1);

          return (
            <div
              key={rowId}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={cn(
                'rounded-xl border border-border bg-surface p-4 shadow-card space-y-3 transition-colors duration-fast',
                isSelected && 'border-primary bg-primary-soft/35',
                onRowClick && 'cursor-pointer',
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2.5">
                  {selectable && (
                    <div onClick={(e) => e.stopPropagation()} className="pt-0.5">
                      <Checkbox
                        checked={isSelected}
                        onChange={(checked) => toggleRowSelection(rowId, checked)}
                        ariaLabel={`Select row ${rowId}`}
                      />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">{primaryCol?.cell(row)}</div>
                </div>
              </div>

              {detailCols.length > 0 && (
                <dl className="grid grid-cols-1 gap-2 border-t border-border pt-2.5 text-xs">
                  {detailCols.map((col) => (
                    <div
                      key={col.id}
                      className="flex items-center justify-between gap-2"
                      onClick={
                        col.id === 'actions' || col.id === 'leadStatus'
                          ? (e) => e.stopPropagation()
                          : undefined
                      }
                    >
                      {col.header ? (
                        <dt className="shrink-0 font-medium text-text-muted">{col.header}</dt>
                      ) : (
                        <dt className="sr-only">Actions</dt>
                      )}
                      <dd className="min-w-0 text-right">{col.cell(row)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          );
        })}
      </div>

      {/* Tablet / Desktop Table (>=640px) */}
      <div className="hidden sm:block overflow-hidden rounded-xl border border-border bg-surface shadow-card">
        <div className="max-h-[600px] overflow-x-auto overflow-y-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead
              className={cn(
                'border-b border-border bg-surface-subtle text-xs font-semibold uppercase tracking-wide text-text-muted',
                stickyHeader && 'sticky top-0 z-20',
              )}
            >
              <tr>
                {selectable && (
                  <th className="sticky left-0 z-30 w-10 bg-surface-subtle px-3 py-3">
                    <Checkbox
                      checked={allOnPageSelected}
                      indeterminate={someOnPageSelected}
                      onChange={togglePageSelection}
                      ariaLabel="Select all rows on this page"
                    />
                  </th>
                )}
                {visibleColumns.map((col, colIdx) => {
                  const isSorted = sortCol === col.id;
                  const isStickyFirst = !selectable && colIdx === 0;
                  return (
                    <th
                      key={col.id}
                      scope="col"
                      className={cn(
                        'whitespace-nowrap px-3 py-3',
                        col.align === 'right' && 'text-right',
                        col.align === 'center' && 'text-center',
                        isStickyFirst && 'sticky left-0 z-30 bg-surface-subtle',
                        col.minWidthClass,
                      )}
                    >
                      {col.sortable && col.accessor ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(col.id)}
                          className="inline-flex items-center gap-1.5 font-semibold text-text-muted hover:text-text"
                        >
                          <span>{col.header}</span>
                          {isSorted ? (
                            sortDir === 'asc' ? (
                              <ArrowUp className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                            ) : (
                              <ArrowDown className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3.5 w-3.5 opacity-50" aria-hidden="true" />
                          )}
                        </button>
                      ) : (
                        col.header
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paginatedRows.map((row) => {
                const rowId = getRowId(row);
                const isSelected = Boolean(selectedIds?.has(rowId));

                return (
                  <tr
                    key={rowId}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={cn(
                      'transition-colors duration-fast',
                      isSelected ? 'bg-primary-soft/60' : 'bg-surface hover:bg-surface-subtle/60',
                      onRowClick && 'cursor-pointer',
                    )}
                  >
                    {selectable && (
                      <td
                        className={cn(
                          'sticky left-0 z-10 px-3 py-3',
                          isSelected ? 'bg-primary-soft' : 'bg-surface',
                        )}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Checkbox
                          checked={isSelected}
                          onChange={(checked) => toggleRowSelection(rowId, checked)}
                          ariaLabel={`Select row ${rowId}`}
                        />
                      </td>
                    )}
                    {visibleColumns.map((col, colIdx) => {
                      const isStickyFirst = !selectable && colIdx === 0;
                      return (
                        <td
                          key={col.id}
                          className={cn(
                            'px-3 py-3 align-middle text-sm text-text',
                            col.align === 'right' && 'text-right',
                            col.align === 'center' && 'text-center',
                            isStickyFirst &&
                              cn(
                                'sticky left-0 z-10',
                                isSelected ? 'bg-primary-soft' : 'bg-surface',
                              ),
                          )}
                        >
                          {col.cell(row)}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {onPageChange && sortedRows.length > pageSize && (
        <Pagination
          page={page}
          pageSize={pageSize}
          totalItems={sortedRows.length}
          onPageChange={onPageChange}
        />
      )}

      {bulkActionsBar}
    </div>
  );
}
