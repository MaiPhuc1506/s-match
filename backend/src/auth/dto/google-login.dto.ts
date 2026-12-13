import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class GoogleLoginDto {
  @IsString()
  @MinLength(1)
  @MaxLength(8192)
  idToken: string;
}

export class GoogleRegistrationDto extends GoogleLoginDto {
  @IsOptional()
  @IsIn(['PLAYER', 'COURT_OWNER'])
  registrationRole?: 'PLAYER' | 'COURT_OWNER';
}
