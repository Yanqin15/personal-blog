const WEAK_SECRET_MARKERS = ['replace-with', 'change-me', 'change_me', 'changeme', 'example', '123456', 'secret_key'];
const WEAK_ADMIN_PASSWORDS = new Set([
  'ChangeMe_2026!',
  'admin123',
  '12345678',
  'password123456',
  'replace-with-strong-admin-password',
]);

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function hasWeakMarker(value: string): boolean {
  const lower = value.toLowerCase();
  return WEAK_SECRET_MARKERS.some((marker) => lower.includes(marker));
}

export function isProductionEnv(): boolean {
  return String(process.env.NODE_ENV || '').toLowerCase() === 'production';
}

export function isUnsafeProductionSiteUrl(siteUrl: string): boolean {
  const raw = (siteUrl || '').trim();
  if (!raw.toLowerCase().startsWith('https://')) return true;
  try {
    const host = new URL(raw).hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0';
  } catch {
    return true;
  }
}

export function assertProductionEnv() {
  if (!isProductionEnv()) return;

  const jwtSecret = process.env.JWT_SECRET || '';
  const revalidateSecret = process.env.REVALIDATE_SECRET || '';
  if (jwtSecret.length < 32 || revalidateSecret.length < 32) {
    fail('JWT_SECRET and REVALIDATE_SECRET must each be at least 32 characters in production');
  }
  if (jwtSecret === revalidateSecret) {
    fail('JWT_SECRET and REVALIDATE_SECRET must not be equal in production');
  }
  if (hasWeakMarker(jwtSecret) || hasWeakMarker(revalidateSecret)) {
    fail('JWT_SECRET and REVALIDATE_SECRET must not contain weak placeholder markers in production');
  }

  const databaseUrl = process.env.DATABASE_URL || '';
  if (
    hasWeakMarker(databaseUrl) ||
    databaseUrl.includes('blog_pass_change_me') ||
    databaseUrl.includes('root_pass_change_me')
  ) {
    fail('DATABASE_URL must not contain default or placeholder passwords in production');
  }

  const adminPassword = process.env.ADMIN_PASSWORD;
  if (adminPassword !== undefined && adminPassword !== '') {
    if (adminPassword.length < 12 || WEAK_ADMIN_PASSWORDS.has(adminPassword) || hasWeakMarker(adminPassword)) {
      fail('ADMIN_PASSWORD is too weak or contains a placeholder marker in production');
    }
  }

  if (String(process.env.COOKIE_SECURE).toLowerCase() !== 'true') {
    fail('COOKIE_SECURE must be true in production');
  }

  if (!(process.env.TRUSTED_PROXIES || '').trim()) {
    fail('TRUSTED_PROXIES must not be empty in production');
  }

  const defaultSiteUrl = (process.env.DEFAULT_SITE_URL || '').trim();
  if (isUnsafeProductionSiteUrl(defaultSiteUrl)) {
    fail('DEFAULT_SITE_URL must be an https URL whose host is not localhost, 127.0.0.1, or 0.0.0.0');
  }
}
