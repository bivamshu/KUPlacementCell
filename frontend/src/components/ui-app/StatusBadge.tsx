const TONES: Record<string, string> = {
  pending: 'border-amber-200 bg-amber-50 text-amber-700',
  draft: 'border-amber-200 bg-amber-50 text-amber-700',
  approved: 'border-green-200 bg-green-50 text-green-700',
  active: 'border-green-200 bg-green-50 text-green-700',
  open: 'border-green-200 bg-green-50 text-green-700',
  rejected: 'border-red-200 bg-red-50 text-red-700',
  suspended: 'border-red-200 bg-red-50 text-red-700',
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${
        TONES[status] ?? 'border-[#E5E7EB] bg-[#F9FAFB] text-[#6B7280]'
      }`}
    >
      {status}
    </span>
  );
}
