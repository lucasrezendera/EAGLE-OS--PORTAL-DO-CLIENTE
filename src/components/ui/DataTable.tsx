import React from 'react';
import { ArrowUpDown } from 'lucide-react';

export interface TableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  sortable?: boolean;
  render: (row: T) => React.ReactNode;
}

interface DataTableProps<T> {
  rows: T[];
  columns: TableColumn<T>[];
  getRowKey: (row: T) => string;
  sortKey?: string;
  sortDirection?: 'asc' | 'desc';
  onSort?: (key: string) => void;
  onRowClick?: (row: T) => void;
  emptySlot?: React.ReactNode;
}

export function DataTable<T>({
  rows,
  columns,
  getRowKey,
  sortKey,
  onSort,
  onRowClick,
  emptySlot,
}: DataTableProps<T>) {
  if (rows.length === 0 && emptySlot) {
    return <>{emptySlot}</>;
  }

  return (
    <div className="rounded-[20px] bg-[#151922] border border-white/[0.06] overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-white/[0.06] text-[12px] text-[#A3AEBA]">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`py-3.5 px-4 font-medium whitespace-nowrap ${
                    col.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  {col.sortable && onSort ? (
                    <button
                      type="button"
                      onClick={() => onSort(col.key)}
                      className={`inline-flex items-center gap-1.5 hover:text-[#F2F4F7] transition-colors ${
                        sortKey === col.key ? 'text-[#9FDCE6]' : ''
                      }`}
                    >
                      <span>{col.header}</span>
                      <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05] text-[14px]">
            {rows.map((row) => (
              <tr
                key={getRowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`transition-colors ${
                  onRowClick ? 'hover:bg-white/[0.03] cursor-pointer' : 'hover:bg-white/[0.015]'
                }`}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`py-3.5 px-4 align-middle ${
                      col.align === 'right' ? 'text-right tabular-nums' : 'text-left'
                    }`}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
