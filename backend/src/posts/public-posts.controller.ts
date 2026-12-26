import { Controller, Get, Param, Post, Query, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { PostsService } from './posts.service';

@Controller('posts')
export class PublicPostsController {
  constructor(private readonly posts: PostsService) {}

  @Get()
  list(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('categorySlug') categorySlug?: string,
    @Query('tagSlug') tagSlug?: string,
    @Query('sort') sort?: string,
  ) {
    return this.posts.listPublic({ page, pageSize, categorySlug, tagSlug, sort });
  }

  @Get('search')
  search(@Query('q') q?: string, @Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    return this.posts.search({ q, page, pageSize });
  }

  @Get('archives')
  archives() {
    return this.posts.archives();
  }

  @Get(':slug')
  detail(@Param('slug') slug: string) {
    return this.posts.getPublicBySlug(slug);
  }

  @Post(':slug/views')
  views(@Param('slug') slug: string, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.posts.recordView(slug, req, res);
  }
}
