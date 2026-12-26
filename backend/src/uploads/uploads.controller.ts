import {
  Controller,
  HttpCode,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { AdminAuthGuard } from '../auth/admin-auth.guard';
import { UploadsService } from './uploads.service';

const MAX_BYTES = Number(process.env.UPLOAD_MAX_BYTES || 5242880);

@Controller('admin/uploads')
@UseGuards(AdminAuthGuard)
export class UploadsController {
  constructor(private readonly uploads: UploadsService) {}

  @Post('image')
  @HttpCode(201)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_BYTES, files: 1 },
    }),
  )
  upload(@UploadedFile() file: Express.Multer.File) {
    return this.uploads.saveImage(file);
  }
}
