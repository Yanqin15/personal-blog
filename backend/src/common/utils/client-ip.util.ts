import { Request } from 'express';

export function getClientIp(req: Request): string {
  const raw = req.ip || req.socket.remoteAddress || '0.0.0.0';
  return raw.startsWith('::ffff:') ? raw.slice(7) : raw;
}
