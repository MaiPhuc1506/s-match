import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import * as fs from 'fs/promises';
import * as path from 'path';
import { UploadsService } from './uploads.service';

const PNG_HEADER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

describe('UploadsService', () => {
  const mockPrisma = {
    playerProfile: { upsert: jest.fn() },
    facility: { findUnique: jest.fn(), update: jest.fn() },
  };
  let service: UploadsService;
  const createdFiles: string[] = [];

  beforeEach(() => {
    jest.clearAllMocks();
    service = new UploadsService(mockPrisma as never);
  });

  afterAll(async () => {
    for (const rel of createdFiles) {
      await fs.rm(path.join(process.cwd(), rel.replace(/^\//, '')), {
        force: true,
      });
    }
  });

  it('rejects unsupported mime types and oversized files', async () => {
    await expect(
      service.uploadAvatar(1, {
        originalname: 'doc.pdf',
        mimetype: 'application/pdf',
        size: 100,
        buffer: PNG_HEADER,
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.uploadAvatar(1, {
        originalname: 'big.png',
        mimetype: 'image/png',
        size: 6 * 1024 * 1024,
        buffer: PNG_HEADER,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('saves valid avatar image and persists avatarUrl', async () => {
    mockPrisma.playerProfile.upsert.mockResolvedValue({ userId: 7 });
    const res = await service.uploadAvatar(7, {
      originalname: 'avatar.png',
      mimetype: 'image/png',
      size: PNG_HEADER.length,
      buffer: PNG_HEADER,
    });
    createdFiles.push(res.avatarUrl);
    expect(res.avatarUrl).toMatch(/^\/uploads\/avatars\/.+\.png$/);
    expect(mockPrisma.playerProfile.upsert).toHaveBeenCalledWith({
      where: { userId: 7 },
      update: { avatarUrl: res.avatarUrl },
      create: { userId: 7, avatarUrl: res.avatarUrl },
    });
  });

  it('enforces facility ownership when uploading facility photo', async () => {
    mockPrisma.facility.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.uploadFacilityPhoto(5, 'OWNER', 99, {
        originalname: 'court.png',
        mimetype: 'image/png',
        size: PNG_HEADER.length,
        buffer: PNG_HEADER,
      }),
    ).rejects.toThrow(NotFoundException);

    mockPrisma.facility.findUnique.mockResolvedValueOnce({
      id: 9,
      ownerId: 2,
      photos: [],
    });
    await expect(
      service.uploadFacilityPhoto(5, 'OWNER', 9, {
        originalname: 'court.png',
        mimetype: 'image/png',
        size: PNG_HEADER.length,
        buffer: PNG_HEADER,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('appends uploaded facility photo for owner', async () => {
    mockPrisma.facility.findUnique.mockResolvedValue({
      id: 9,
      ownerId: 5,
      photos: ['/uploads/facilities/existing.png'],
    });
    mockPrisma.facility.update.mockImplementation(({ data }) =>
      Promise.resolve({ id: 9, photos: data.photos }),
    );
    const res = await service.uploadFacilityPhoto(5, 'OWNER', 9, {
      originalname: 'court.png',
      mimetype: 'image/png',
      size: PNG_HEADER.length,
      buffer: PNG_HEADER,
    });
    createdFiles.push(res.photoUrl);
    expect(res.photoUrl).toMatch(/^\/uploads\/facilities\/.+\.png$/);
    expect(res.photos).toEqual([
      '/uploads/facilities/existing.png',
      res.photoUrl,
    ]);
  });
});
