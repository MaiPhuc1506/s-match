import {
  Controller,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '../auth/roles.enum';
import { UploadsService, type UploadedImageFile } from './uploads.service';

@ApiTags('Uploads')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  @Post('avatar')
  @Roles(Role.PLAYER, Role.OWNER, Role.ADMIN)
  @ApiOperation({ summary: 'Upload player avatar image' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  uploadAvatar(
    @Req() req: { user: { sub?: number; userId?: number } },
    @UploadedFile() file: UploadedImageFile | undefined,
  ) {
    return this.uploadsService.uploadAvatar(
      req.user.sub ?? req.user.userId!,
      file,
    );
  }

  @Post('facilities/:id/photo')
  @Roles(Role.OWNER, Role.ADMIN)
  @ApiOperation({ summary: 'Upload facility photo' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  uploadFacilityPhoto(
    @Req() req: { user: { sub?: number; userId?: number; role: string } },
    @Param('id', ParseIntPipe) facilityId: number,
    @UploadedFile() file: UploadedImageFile | undefined,
  ) {
    return this.uploadsService.uploadFacilityPhoto(
      req.user.sub ?? req.user.userId!,
      req.user.role,
      facilityId,
      file,
    );
  }
}
