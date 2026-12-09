import clsx from 'clsx';
import { Archive, LoaderCircle, MailCheck } from 'lucide-react';
import { useState } from 'react';
import { IconButton } from '@/components/ui';
import { requestQuickAction } from '@/features/messaging';
import { quickActionOf, type FeedItem, type Source } from '@/features/sources';
import { formatAge } from '@/utils/format-time';
import { openPage } from '../open-page';

const STATUS_DOT: Record<string, string> = {
  triggered: 'bg-danger shadow-[0_0_0_3px_rgb(235_87_87/0.18)]',
  acknowledged: 'bg-warning',
};

export function ItemRow({ item, source, onError }: { item: FeedItem; source: Source; onError: (message: string) => void }) {
  const [busy, setBusy] = useState(false);
  const isMail = source.kind === 'gmail';
  const hasAction = isMail && !!item.threadId;
  const action = isMail && quickActionOf(source) === 'markRead'
    ? { label: 'Mark as read', Icon: MailCheck }
    : { label: 'Archive', Icon: Archive };

  const runAction = async () => {
    setBusy(true);
    const result = await requestQuickAction(source.id, item.id).catch((error: Error) => ({ ok: false, error: error.message }));
    if (!result.ok) {
      setBusy(false);
      onError(result.error ?? `Could not ${action.label.toLowerCase()} this email`);
    }
  };

  return (
    <li className={clsx('group relative mx-1.5 transition-opacity', busy && 'pointer-events-none opacity-40')}>
      <button
        type="button"
        onClick={() => void openPage(item.url)}
        className="flex w-full cursor-pointer items-start gap-3 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-hover"
      >
        <span className="flex h-5 w-2 shrink-0 items-center justify-center">
          <span className={clsx('size-1.5 rounded-full', item.status ? STATUS_DOT[item.status] : 'bg-accent')} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-[13px] font-medium text-fg">{isMail ? item.author : item.title}</span>
            <span className={clsx('ml-auto shrink-0 text-xs text-fg-subtle tabular-nums', hasAction && 'group-hover:invisible')}>
              {formatAge(item.timestamp)}
            </span>
          </span>
          <span className="block truncate text-[13px] text-fg-muted">{isMail ? item.title : item.author}</span>
          {item.snippet && <span className="mt-px block truncate text-xs text-fg-subtle">{item.snippet}</span>}
        </span>
      </button>

      {hasAction && (
        <div className="absolute top-1.5 right-2 hidden rounded-md border border-line-strong bg-raised shadow-lg group-hover:flex">
          <IconButton label={action.label} onClick={() => void runAction()} className="size-6 [&_svg]:size-3.5">
            {busy ? <LoaderCircle className="animate-spin" /> : <action.Icon strokeWidth={1.75} />}
          </IconButton>
        </div>
      )}
    </li>
  );
}
