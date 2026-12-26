import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, UseGuards } from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { IsInt, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Type } from 'class-transformer';
import { AdminAuthGuard } from '../auth/admin-auth.guard';
import { CategoriesService } from './categories.service';

class CategoryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  slug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number;
}

class UpdateCategoryDto extends PartialType(CategoryDto) {}

@Controller()
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get('categories')
  listPublic() {
    return this.categories.listPublic();
  }

  @Get('categories/:slug')
  getPublic(@Param('slug') slug: string) {
    return this.categories.getPublicBySlug(slug);
  }

  @Get('admin/categories')
  @UseGuards(AdminAuthGuard)
  listAdmin() {
    return this.categories.listAdmin();
  }

  @Post('admin/categories')
  @UseGuards(AdminAuthGuard)
  create(@Body() dto: CategoryDto) {
    return this.categories.create(dto);
  }

  @Put('admin/categories/:id')
  @UseGuards(AdminAuthGuard)
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCategoryDto) {
    return this.categories.update(id, dto);
  }

  @Delete('admin/categories/:id')
  @UseGuards(AdminAuthGuard)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.categories.remove(id);
  }
}
