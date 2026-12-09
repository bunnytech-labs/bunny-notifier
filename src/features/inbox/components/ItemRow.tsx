import clsx from 'clsx';
import type { FeedItem, SourceKind } from '@/features/sources';
import { formatAge } from '@/utils/format-time';
import { openPage } from '../open-page';

const STATUS_DOT: Record<string, string> = {
  triggered: 'bg-red-500',
  acknowledged: 'bg-amber-400',
};

export function ItemRow({ item, kind }: { item: FeedItem; kind: SourceKind }) {
  const isMail = kind === 'gmail';
  const heading = isMail ? item.author : item.title;
  const subheading = isMail ? item.title : item.author;

  return (
    <li>
      <button
        type="button"
        onClick={() => void openPage(item.url)}
        className="flex w-full cursor-pointer items-start gap-2.5 px-4 py-2 text-left transition-colors hover:bg-white/5"
      >
        {item.status && (
          <span
            title={item.status}
            className={clsx('mt-1.5 size-2 shrink-0 rounded-full', STATUS_DOT[item.status] ?? 'bg-white/30')}
          />
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="truncate text-sm font-medium text-white/90">{heading}</span>
            <span className="ml-auto shrink-0 text-xs text-white/40">{formatAge(item.timestamp)}</span>
          </span>
          <span className="block truncate text-[13px] text-white/70">{subheading}</span>
          {item.snippet && <span className="block truncate text-xs text-white/40">{item.snippet}</span>}
        </span>
      </button>
    </li>
  );
}
