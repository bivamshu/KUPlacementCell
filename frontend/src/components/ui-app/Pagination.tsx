import { secondaryButton } from './styles';

export function Pagination({
  offset,
  pageSize,
  total,
  onChange,
}: {
  offset: number;
  pageSize: number;
  total: number;
  onChange: (offset: number) => void;
}) {
  if (total <= pageSize && offset === 0) return null;
  return (
    <div className="flex items-center justify-between gap-3 text-sm text-[#6B7280]">
      <span>
        {Math.min(offset + 1, total)}–{Math.min(offset + pageSize, total)} of {total}
      </span>
      <div className="flex gap-2">
        <button type="button" className={secondaryButton} disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - pageSize))}>
          Previous
        </button>
        <button type="button" className={secondaryButton} disabled={offset + pageSize >= total} onClick={() => onChange(offset + pageSize)}>
          Next
        </button>
      </div>
    </div>
  );
}
