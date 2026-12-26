import { Logger } from '@nestjs/common';

const logger = new Logger('Revalidate');

export const CACHE_WARNING = '保存已成功，前台页面将在 60 秒内自动同步';

export type RevalidateResult = {
  revalidated: boolean;
  cacheWarning?: string;
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function triggerRevalidate(tags: string[]): Promise<RevalidateResult> {
  const base = process.env.FRONTEND_INTERNAL_URL;
  const secret = process.env.REVALIDATE_SECRET;
  if (!base || !secret) {
    logger.error(
      JSON.stringify({
        event: 'revalidate_failed',
        attempts: 3,
        tags,
        error: 'FRONTEND_INTERNAL_URL or REVALIDATE_SECRET missing',
      }),
    );
    return { revalidated: false, cacheWarning: CACHE_WARNING };
  }

  const delays = [0, 150, 300];
  let lastError = '';
  for (let i = 0; i < delays.length; i++) {
    if (delays[i] > 0) await sleep(delays[i]);
    try {
      const res = await fetch(`${base.replace(/\/$/, '')}/api/revalidate`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-revalidate-secret': secret,
        },
        body: JSON.stringify({ tags }),
        signal: AbortSignal.timeout(1000),
      });
      if (res.ok) return { revalidated: true };
      lastError = `HTTP ${res.status}`;
    } catch (err) {
      lastError = (err as Error).message;
    }
  }

  logger.error(
    JSON.stringify({
      event: 'revalidate_failed',
      attempts: 3,
      tags,
      error: lastError,
    }),
  );
  return { revalidated: false, cacheWarning: CACHE_WARNING };
}

export function withRevalidate<T extends Record<string, unknown>>(
  payload: T,
  result: RevalidateResult,
): T & RevalidateResult {
  return {
    ...payload,
    revalidated: result.revalidated,
    ...(result.cacheWarning ? { cacheWarning: result.cacheWarning } : {}),
  };
}
