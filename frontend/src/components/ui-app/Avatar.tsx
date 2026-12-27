import { initials } from '../../lib/format';

export function Avatar({ name, src }: { name: string; src: string | null }) {
  return src ? (
    <img src={src} alt="" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
  ) : (
    <div
      aria-hidden
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-xs font-bold text-[#2563EB]"
    >
      {initials(name)}
    </div>
  );
}
