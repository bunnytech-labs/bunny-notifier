import { useEffect, useState } from 'react';
import type { WxtStorageItem } from '#imports';

/** Current value of a storage item, kept live as other contexts change it. */
export function useStorageValue<T>(item: WxtStorageItem<T, Record<string, unknown>>): T | undefined {
  const [value, setValue] = useState<T>();

  useEffect(() => {
    void item.getValue().then(setValue);
    return item.watch((next) => setValue(next));
  }, [item]);

  return value;
}
