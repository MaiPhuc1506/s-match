import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { CourtStatus } from '@prisma/client';

export class UpdateCourtDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  number?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string;

  @ApiPropertyOptional({ example: 'Sân 1 (VIP)' })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ example: 'INDOOR', description: 'INDOOR hoặc OUTDOOR' })
  @IsString()
  @IsOptional()
  courtType?: string;

  @ApiPropertyOptional({ enum: CourtStatus, description: 'ACTIVE, MAINTENANCE hoặc INACTIVE' })
  @IsEnum(CourtStatus)
  @IsOptional()
  status?: CourtStatus;
}
