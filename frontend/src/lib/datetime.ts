import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';

dayjs.extend(utc);
dayjs.extend(timezone);

const SITE_TIMEZONE = process.env.NEXT_PUBLIC_SITE_TIMEZONE || 'Asia/Shanghai';

export function formatSiteDate(value: string | Date) {
  return dayjs(value).tz(SITE_TIMEZONE).format('YYYY/M/D');
}

export function formatSiteDateTime(value: string | Date) {
  return dayjs(value).tz(SITE_TIMEZONE).format('YYYY/M/D HH:mm:ss');
}
