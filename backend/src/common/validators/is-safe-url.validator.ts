import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

export function isSafeUrl(value: unknown, opts?: { allowMailto?: boolean }): boolean {
  if (value === null || value === undefined || value === '') return true;
  if (typeof value !== 'string') return false;
  const raw = value.trim();
  if (!raw) return true;
  const lower = raw.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) {
    return false;
  }
  if (raw.startsWith('/') && !raw.startsWith('//')) {
    return !raw.includes('\\') && !lower.includes('javascript:');
  }
  try {
    const url = new URL(raw);
    const protocol = url.protocol.toLowerCase();
    if (protocol === 'http:' || protocol === 'https:') return true;
    if (opts?.allowMailto && protocol === 'mailto:') return true;
    return false;
  } catch {
    return false;
  }
}

@ValidatorConstraint({ name: 'isSafeUrl', async: false })
export class IsSafeUrlConstraint implements ValidatorConstraintInterface {
  validate(value: unknown, args: ValidationArguments) {
    const allowMailto = Boolean(args.constraints?.[0]);
    return isSafeUrl(value, { allowMailto });
  }

  defaultMessage() {
    return 'URL 仅允许 http/https、站内路径，或在允许时使用 mailto';
  }
}

export function IsSafeUrl(allowMailto = false, validationOptions?: ValidationOptions) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      target: object.constructor,
      propertyName,
      options: validationOptions,
      constraints: [allowMailto],
      validator: IsSafeUrlConstraint,
    });
  };
}
