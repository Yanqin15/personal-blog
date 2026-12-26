import { Controller, Get } from '@nestjs/common';
import { PostsService } from './posts/posts.service';

@Controller('sitemap-data')
export class SitemapController {
  constructor(private readonly posts: PostsService) {}

  @Get()
  data() {
    return this.posts.sitemapData();
  }
}
