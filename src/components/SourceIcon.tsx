import clsx from 'clsx';
import { Mail, Siren } from 'lucide-react';
import type { SourceKind } from '@/features/sources';

export function SourceIcon({ kind, className }: { kind: SourceKind; className?: string }) {
  const Icon = kind === 'gmail' ? Mail : Siren;
  return (
    <span
      className={clsx(
        'inline-flex size-7 shrink-0 items-center justify-center rounded-md',
        kind === 'gmail' ? 'bg-red-500/15 text-red-300' : 'bg-emerald-500/15 text-emerald-300',
        className,
      )}
    >
      <Icon className="size-4" />
    </span>
  );
}
