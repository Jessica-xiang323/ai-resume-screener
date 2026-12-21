import { useMemo, useState } from "react";
import type { ReactNode } from "react";

export interface TableColumn<T> {
  key: string;
  header: string;
  width?: number | string;
  align?: "left" | "center" | "right";
  sortValue?: (row: T) => number | string;
  render?: (row: T) => ReactNode;
}

interface TableProps<T> {
  columns: TableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  empty?: ReactNode;
  ariaLabel?: string;
}

export function Table<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  empty = "暂无数据",
  ariaLabel,
}: TableProps<T>) {
  const [sort, setSort] = useState<{ key: string; dir: "asc" | "desc" } | null>(null);

  const sortedRows = useMemo(() => {
    if (!sort) return rows;
    const column = columns.find((item) => item.key === sort.key);
    if (!column?.sortValue) return rows;
    const accessor = column.sortValue;
    return [...rows].sort((a, b) => {
      const left = accessor(a);
      const right = accessor(b);
      if (left === right) return 0;
      const compare = left > right ? 1 : -1;
      return sort.dir === "asc" ? compare : -compare;
    });
  }, [rows, sort, columns]);

  function toggleSort(key: string) {
    const column = columns.find((item) => item.key === key);
    if (!column?.sortValue) return;
    setSort((previous) => {
      if (previous?.key !== key) return { key, dir: "asc" };
      return previous.dir === "asc" ? { key, dir: "desc" } : null;
    });
  }

  return (
    <div className="ui-table-wrap">
      <table className="ui-table" aria-label={ariaLabel}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                style={{ width: column.width }}
                className={`align-${column.align ?? "left"}`}
                aria-sort={
                  sort?.key === column.key
                    ? sort.dir === "asc"
                      ? "ascending"
                      : "descending"
                    : undefined
                }
              >
                <button
                  type="button"
                  className={`ui-th-btn${column.sortValue ? " is-sortable" : ""}`}
                  disabled={!column.sortValue}
                  onClick={() => toggleSort(column.key)}
                >
                  {column.header}
                  {column.sortValue && (
                    <span
                      className={`ui-sort-indicator${
                        sort?.key === column.key ? ` is-${sort.dir}` : ""
                      }`}
                    >
                      ⌃
                    </span>
                  )}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sortedRows.map((row) => (
            <tr
              key={rowKey(row)}
              data-table-row
              className={onRowClick ? "is-clickable" : ""}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
            >
              {columns.map((column) => (
                <td key={column.key} className={`align-${column.align ?? "left"}`}>
                  {column.render
                    ? column.render(row)
                    : String((row as Record<string, unknown>)[column.key] ?? "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {sortedRows.length === 0 && <div className="ui-table-empty">{empty}</div>}
    </div>
  );
}
