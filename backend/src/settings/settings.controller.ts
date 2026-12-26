import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { AdminAuthGuard } from '../auth/admin-auth.guard';
import { IsSafeUrl } from '../common/validators/is-safe-url.validator';
import { SettingsService } from './settings.service';

class SocialLinkDto {
  @IsString()
  @MaxLength(40)
  name!: string;

  @IsString()
  @MaxLength(500)
  @IsSafeUrl(true)
  url!: string;
}

class UpdateSettingsDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  siteTitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  siteSubtitle?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true, require_tld: false })
  siteUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  defaultSeoDescription?: string | null;

  @IsOptional()
  @IsString()
  aboutContentMd?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  footerText?: string | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SocialLinkDto)
  socialLinks?: SocialLinkDto[];
}

@Controller()
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get('settings/public')
  getPublic() {
    return this.settings.getPublic();
  }

  @Get('admin/settings')
  @UseGuards(AdminAuthGuard)
  getAdmin() {
    return this.settings.getAdmin();
  }

  @Put('admin/settings')
  @UseGuards(AdminAuthGuard)
  update(@Body() dto: UpdateSettingsDto) {
    return this.settings.update(dto);
  }

  @Get('admin/overview')
  @UseGuards(AdminAuthGuard)
  overview() {
    return this.settings.overview();
  }
}
