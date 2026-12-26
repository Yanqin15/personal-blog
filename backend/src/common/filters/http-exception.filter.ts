import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = '服务器内部错误';
    let details: unknown = null;

    const multerCode =
      exception && typeof exception === 'object' && 'code' in exception
        ? String((exception as { code?: unknown }).code || '')
        : '';
    const multerName =
      exception && typeof exception === 'object' && 'name' in exception
        ? String((exception as { name?: unknown }).name || '')
        : '';

    if (multerName === 'MulterError' || multerCode === 'LIMIT_FILE_SIZE') {
      statusCode = HttpStatus.BAD_REQUEST;
      code = 'VALIDATION_ERROR';
      message = multerCode === 'LIMIT_FILE_SIZE' ? '文件大小超过 5 MB 上限' : '上传参数错误';
    } else if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (body && typeof body === 'object') {
        const obj = body as Record<string, unknown>;
        if (typeof obj.code === 'string') code = obj.code;
        if (typeof obj.message === 'string') message = obj.message;
        else if (Array.isArray(obj.message)) {
          message = '请求参数不合法';
          details = obj.message;
          code = 'VALIDATION_ERROR';
          statusCode = HttpStatus.BAD_REQUEST;
        }
        if (obj.details !== undefined) details = obj.details;
      }
      if (code === 'INTERNAL_ERROR') {
        if (statusCode === 400) code = 'VALIDATION_ERROR';
        else if (statusCode === 401) code = 'UNAUTHORIZED';
        else if (statusCode === 404) {
          code = 'NOT_FOUND';
          message = '请求的资源不存在';
        } else if (statusCode === 409) code = 'CONFLICT';
        else if (statusCode === 429) code = 'TOO_MANY_REQUESTS';
        else if (statusCode === 503) code = 'SERVICE_UNAVAILABLE';
      }
      if (statusCode === 413) {
        statusCode = HttpStatus.BAD_REQUEST;
        code = 'VALIDATION_ERROR';
        message = '文件大小超过 5 MB 上限';
      }
      if (statusCode === 429 && details && typeof details === 'object' && details !== null) {
        const retryAfter = (details as { retryAfter?: number }).retryAfter;
        if (retryAfter) res.setHeader('Retry-After', String(retryAfter));
      }
    } else {
      this.logger.error(exception);
    }

    res.status(statusCode).json({ statusCode, code, message, details });
  }
}
