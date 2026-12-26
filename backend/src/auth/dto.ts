import { IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { USERNAME_REGEX } from '../common/utils/slug.util';

export class LoginDto {
  @IsString()
  @Matches(USERNAME_REGEX, { message: '用户名格式不正确' })
  username!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;
}
