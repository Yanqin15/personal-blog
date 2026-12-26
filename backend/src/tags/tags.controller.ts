import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, UseGuards } from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { AdminAuthGuard } from '../auth/admin-auth.guard';
import { TagsService } from './tags.service';

class TagDto {
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  slug?: string;
}

class UpdateTagDto extends PartialType(TagDto) {}

@Controller()
export class TagsController {
  constructor(private readonly tags: TagsService) {}

  @Get('tags')
  listPublic() {
    return this.tags.listPublic();
  }

  @Get('tags/:slug')
  getPublic(@Param('slug') slug: string) {
    return this.tags.getPublicBySlug(slug);
  }

  @Get('admin/tags')
  @UseGuards(AdminAuthGuard)
  listAdmin() {
    return this.tags.listAdmin();
  }

  @Post('admin/tags')
  @UseGuards(AdminAuthGuard)
  create(@Body() dto: TagDto) {
    return this.tags.create(dto);
  }

  @Put('admin/tags/:id')
  @UseGuards(AdminAuthGuard)
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateTagDto) {
    return this.tags.update(id, dto);
  }

  @Delete('admin/tags/:id')
  @UseGuards(AdminAuthGuard)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.tags.remove(id);
  }
}
