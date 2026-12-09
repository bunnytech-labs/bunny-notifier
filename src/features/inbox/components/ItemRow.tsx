import clsx from 'clsx';
import { Archive, CircleCheck, LoaderCircle, MailCheck } from 'lucide-react';
import { useState } from 'react';
import { IconButton } from '@/components/ui';
import { requestQuickAction, requestSilence } from '@/features/messaging';
import { quickActionOf, type FeedItem, type Source } from '@/features/sources';
import { formatAge } from '@/utils/format-time';
import { openPage } from '../open-page';

const STATUS_DOT: Record<string, string> = {
  triggered: 'bg-danger shadow-[0_0_0_3px_rgb(235_87_87/0.18)]',
  acknowledged: 'bg-warning',
};

const ACTIONS = {
  archive: { label: 'Archive', Icon: Archive },
  markRead: { label: 'Mark as read', Icon: MailCheck },
  resolve: { label: 'Done', Icon: CircleCheck },
};

export function ItemRow({ item, source }: { item: FeedItem; source: Source }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const hasAction = source.kind === 'pagerduty' || !!item.threadId;
  const action = ACTIONS[source.kind === 'pagerduty' ? 'resolve' : quickActionOf(source)];

  const runAction = async () => {
    setBusy(true);
    setError(undefined);
    const result = await requestQuickAction(source.id, item.id).catch((failure: Error) => ({ ok: false, error: failure.message }));
    if (!result.ok) {
      setBusy(false);
      setError(result.error ?? `Could not ${action.label.toLowerCase()} this item`);
    }
  };

  /** Opening a triggered incident means someone is on it, so it stops ringing. */
  const open = async () => {
    if (item.urgent && source.kind === 'pagerduty') await requestSilence([{ sourceId: source.id, itemIds: [item.id] }]).catch(() => undefined);
    await openPage(item.url);
  };

  return (
    <li className={clsx('group relative mx-2 transition-opacity', busy && 'pointer-events-none opacity-40')}>
      <button
        type="button"
        onClick={() => void open()}
        className="flex w-full cursor-pointer items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-hover"
      >
        <span className="flex h-5 w-2 shrink-0 items-center justify-center">
          <span className={clsx('size-1.5 rounded-full', item.status ? STATUS_DOT[item.status] : 'bg-accent')} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-sm font-medium text-fg">{item.author}</span>
            <span className={clsx('ml-auto shrink-0 text-[13px] text-fg-subtle tabular-nums', hasAction && 'group-hover:invisible')}>
              {formatAge(item.timestamp)}
            </span>
          </span>
          <span className="block truncate text-sm text-fg-muted">{item.title}</span>
          {item.snippet && <span className="mt-px block truncate text-[13px] text-fg-subtle">{item.snippet}</span>}
        </span>
      </button>

      {error && (
        <p role="alert" className="mx-3 mb-2 ml-8 rounded-md border border-danger/25 bg-danger/10 px-2.5 py-1.5 text-[13px] text-fg">
          {error}
        </p>
      )}

      {hasAction && (
        <div className="absolute top-2 right-2.5 hidden rounded-md border border-line-strong bg-raised shadow-lg group-hover:flex">
          <IconButton label={action.label} onClick={() => void runAction()} className="size-8 text-fg">
            {busy ? <LoaderCircle className="animate-spin" /> : <action.Icon strokeWidth={1.75} />}
          </IconButton>
        </div>
      )}
    </li>
  );
}
