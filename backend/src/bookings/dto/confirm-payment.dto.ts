import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ConfirmPaymentDto {
  @ApiPropertyOptional({
    description: 'Optional pay-at-court note (e.g. cash or bank transfer reference)',
    maxLength: 200,
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  paymentNote?: string;
}
