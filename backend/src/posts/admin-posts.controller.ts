import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { Request } from 'express';
import { AdminAuthGuard } from '../auth/admin-auth.guard';
import { IsSafeUrl } from '../common/validators/is-safe-url.validator';
import { PostsService } from './posts.service';

class CreatePostDto {
  @IsOptional() @IsString() @MaxLength(120) title?: string;
  @IsOptional() @IsString() @MaxLength(120) slug?: string;
  @IsOptional() @IsString() @MaxLength(300) summary?: string;
  @IsOptional() @IsString() contentMd?: string;
  @IsOptional() @IsString() @MaxLength(500) @IsSafeUrl(false) coverUrl?: string | null;
  @IsOptional() @IsIn(['draft', 'published', 'archived']) status?: string;
  @IsOptional() @IsBoolean() isPinned?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() categoryId?: number | null;
  @IsOptional() @IsString() @MaxLength(120) seoTitle?: string | null;
  @IsOptional() @IsString() @MaxLength(200) seoDescription?: string | null;
  @IsOptional()
  @IsArray()
  @Transform(({ value }) => (Array.isArray(value) ? [...new Set(value.map((item) => Number(item)))] : value))
  @IsInt({ each: true })
  tagIds?: number[];
}

class UpdatePostDto extends CreatePostDto {
  @Type(() => Number)
  @IsInt()
  version!: number;
}

class PatchStatusDto {
  @IsOptional() @IsIn(['draft', 'published', 'archived']) status?: 'draft' | 'published' | 'archived';
  @IsOptional() @IsBoolean() isPinned?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() version?: number;
}

@Controller('admin/posts')
@UseGuards(AdminAuthGuard)
export class AdminPostsController {
  constructor(private readonly posts: PostsService) {}

  @Get()
  list(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('status') status?: string,
    @Query('keyword') keyword?: string,
  ) {
    return this.posts.listAdmin({ page, pageSize, status, keyword });
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.posts.getAdmin(id);
  }

  @Post()
  create(@Body() dto: CreatePostDto, @Req() req: Request & { user: { id: number } }) {
    return this.posts.create(req.user.id, dto);
  }

  @Put(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdatePostDto) {
    return this.posts.update(id, dto);
  }

  @Patch(':id/status')
  patchStatus(@Param('id', ParseIntPipe) id: number, @Body() dto: PatchStatusDto) {
    return this.posts.patchStatus(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.posts.remove(id);
  }
}
