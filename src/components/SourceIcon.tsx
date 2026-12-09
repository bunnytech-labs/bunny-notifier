import clsx from 'clsx';
import { Mail, Siren } from 'lucide-react';
import type { SourceKind } from '@/features/sources';

const STYLES: Record<SourceKind, { Icon: typeof Mail; className: string }> = {
  gmail: { Icon: Mail, className: 'bg-[#ea4335]/12 text-[#ff7b6e] ring-[#ea4335]/25' },
  pagerduty: { Icon: Siren, className: 'bg-[#06ac38]/12 text-[#4cd47a] ring-[#06ac38]/25' },
};

export function SourceIcon({ kind, className }: { kind: SourceKind; className?: string }) {
  const { Icon, className: tone } = STYLES[kind];
  return (
    <span
      className={clsx('inline-flex size-5 shrink-0 items-center justify-center rounded-[5px] ring-1 ring-inset', tone, className)}
    >
      <Icon className="size-3" strokeWidth={2} />
    </span>
  );
}
