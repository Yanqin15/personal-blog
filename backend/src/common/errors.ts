import { HttpException, HttpStatus } from '@nestjs/common';

export class AppException extends HttpException {
  constructor(
    statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details: unknown = null,
  ) {
    super({ statusCode, code, message, details }, statusCode);
  }
}

export const Errors = {
  validation: (message = '请求参数不合法', details: unknown = null) =>
    new AppException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', message, details),
  unauthorized: (message = '未登录或登录已失效') =>
    new AppException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', message, null),
  notFound: () =>
    new AppException(HttpStatus.NOT_FOUND, 'NOT_FOUND', '请求的资源不存在', null),
  slugConflict: (message = 'Slug 已存在') =>
    new AppException(HttpStatus.CONFLICT, 'SLUG_CONFLICT', message, null),
  nameConflict: (message = '名称已存在') =>
    new AppException(HttpStatus.CONFLICT, 'NAME_CONFLICT', message, null),
  versionConflict: () =>
    new AppException(HttpStatus.CONFLICT, 'VERSION_CONFLICT', '文章已被其他人更新，请刷新后重试', null),
  categoryNotEmpty: (postCount: number) =>
    new AppException(HttpStatus.CONFLICT, 'CATEGORY_NOT_EMPTY', '分类下仍有文章，无法删除', { postCount }),
  tooMany: (retryAfterSec: number) =>
    new AppException(HttpStatus.TOO_MANY_REQUESTS, 'TOO_MANY_REQUESTS', '登录尝试过于频繁，请稍后再试', {
      retryAfter: retryAfterSec,
    }),
};
