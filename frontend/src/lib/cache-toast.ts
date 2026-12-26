import { toast } from 'sonner';

export type CacheAware = {
  revalidated?: boolean;
  cacheWarning?: string;
};

export function notifySaveResult(result: CacheAware | null | undefined, successText = '已保存') {
  if (result && result.revalidated === false && result.cacheWarning) {
    toast.warning(result.cacheWarning);
    return;
  }
  toast.success(successText);
}
