import { useState } from 'react';
import { Flag } from 'lucide-react';
import { reportsApi } from '../../lib/api';
import { ReasonDialog } from './ReasonDialog';

export function ReportButton({ userId, name }: { userId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);

  if (sent) return <span className="text-xs text-[#6B7280]">Report sent</span>;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 text-xs font-medium text-[#6B7280] hover:text-red-600"
      >
        <Flag size={12} /> Report
      </button>
      {open && (
        <ReasonDialog
          title={`Report ${name}`}
          description="Tell the placement office what happened."
          minLength={10}
          submitLabel="Send report"
          onSubmit={async (reason) => {
            await reportsApi.create(userId, reason);
            setSent(true);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
