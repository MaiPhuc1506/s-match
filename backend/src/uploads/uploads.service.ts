import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { Role } from '../auth/roles.enum';

export interface UploadedImageFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TO_EXT = new Map<string, string>([
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

function hasValidImageMagicBytes(buffer: Buffer, ext: string): boolean {
  if (buffer.length < 12) return false;
  if (ext === 'jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (ext === 'png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (ext === 'webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

@Injectable()
export class UploadsService {
  constructor(private readonly prisma: PrismaService) {}

  async saveImage(
    file: UploadedImageFile | undefined,
    subfolder: 'avatars' | 'facilities',
  ): Promise<string> {
    if (!file || !file.buffer || file.size <= 0) {
      throw new BadRequestException('Vui lòng chọn tệp ảnh hợp lệ.');
    }
    if (file.size > MAX_IMAGE_BYTES) {
      throw new BadRequestException('Kích thước ảnh tối đa là 5MB.');
    }
    const ext = ALLOWED_MIME_TO_EXT.get(file.mimetype?.toLowerCase() ?? '');
    if (!ext || !hasValidImageMagicBytes(file.buffer, ext)) {
      throw new BadRequestException(
        'Chỉ hỗ trợ định dạng ảnh JPEG, PNG hoặc WebP.',
      );
    }

    const dir = path.join(process.cwd(), 'uploads', subfolder);
    await fs.mkdir(dir, { recursive: true });
    const filename = `${randomUUID()}.${ext}`;
    await fs.writeFile(path.join(dir, filename), file.buffer);
    return `/uploads/${subfolder}/${filename}`;
  }

  async uploadAvatar(userId: number, file: UploadedImageFile | undefined) {
    const avatarUrl = await this.saveImage(file, 'avatars');
    await this.prisma.playerProfile.upsert({
      where: { userId },
      update: { avatarUrl },
      create: { userId, avatarUrl },
    });
    return { avatarUrl };
  }

  async uploadFacilityPhoto(
    userId: number,
    userRole: string,
    facilityId: number,
    file: UploadedImageFile | undefined,
  ) {
    const facility = await this.prisma.facility.findUnique({
      where: { id: facilityId },
      select: { id: true, ownerId: true, photos: true },
    });
    if (!facility) {
      throw new NotFoundException(`Không tìm thấy cơ sở với ID ${facilityId}`);
    }
    if (userRole !== Role.ADMIN && facility.ownerId !== userId) {
      throw new ForbiddenException(
        'Bạn không có quyền tải ảnh lên cho cơ sở này.',
      );
    }

    const photoUrl = await this.saveImage(file, 'facilities');
    const updated = await this.prisma.facility.update({
      where: { id: facilityId },
      data: {
        photos: [...facility.photos, photoUrl],
      },
      select: { id: true, photos: true },
    });
    return { photoUrl, photos: updated.photos };
  }
}
