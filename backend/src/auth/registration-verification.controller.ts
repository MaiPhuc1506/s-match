import { Body, Controller, Post, Req } from '@nestjs/common';
import { RecoveryRequestDto, RecoveryVerifyDto } from './dto/password-recovery.dto';
import { PasswordRecoveryService } from './password-recovery.service';
import { RegistrationVerificationService } from './registration-verification.service';

@Controller('auth/email-verification')
export class RegistrationVerificationController {
  constructor(private readonly service: RegistrationVerificationService, private readonly limits: PasswordRecoveryService) {}
  @Post('request')
  request(@Req() req: any, @Body() dto: RecoveryRequestDto) {
    this.limits.limit('registration:' + req.ip, 'request');
    return this.service.request(dto.email);
  }
  @Post('verify')
  verify(@Req() req: any, @Body() dto: RecoveryVerifyDto) {
    this.limits.limit('registration:' + req.ip, 'verify');
    return this.service.verify(dto.email, dto.code);
  }
}
