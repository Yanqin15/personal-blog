import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminPostsController } from './admin-posts.controller';
import { PostsService } from './posts.service';
import { PublicPostsController } from './public-posts.controller';
import { ViewDedupService } from './view-dedup.service';

@Module({
  imports: [AuthModule],
  controllers: [PublicPostsController, AdminPostsController],
  providers: [PostsService, ViewDedupService],
  exports: [PostsService],
})
export class PostsModule {}
