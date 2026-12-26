import { Controller, Get, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { AdminAuthGuard } from '../auth/admin-auth.guard';
import { ExportService } from './export.service';

@Controller()
export class ExportController {
  constructor(private readonly exportService: ExportService) {}

  @Get('admin/export')
  @UseGuards(AdminAuthGuard)
  async exportSite(@Res() res: Response) {
    const archive = await this.exportService.createArchive();
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="blog-export-${stamp}.zip"`);
    archive.pipe(res);
    await archive.finalize();
  }
}
