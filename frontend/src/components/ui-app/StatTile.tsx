import { Link } from 'react-router';

export function StatTile({ label, value, to }: { label: string; value: number | string; to?: string }) {
  const content = (
    <>
      <p className="text-xs font-medium text-[#6B7280]">{label}</p>
      <p className="mt-1 text-2xl font-bold text-[#111827]">
        {typeof value === 'number' ? value.toLocaleString() : value}
      </p>
    </>
  );
  const className = 'rounded-2xl border border-[#E5E7EB] bg-white p-4';
  return to ? (
    <Link to={to} className={`${className} block hover:border-[#2563EB]`}>
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}
