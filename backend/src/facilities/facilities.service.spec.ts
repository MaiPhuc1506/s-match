import { Test, TestingModule } from '@nestjs/testing';
import { FacilitiesService } from './facilities.service';
import { PrismaService } from '../prisma/prisma.service';

describe('FacilitiesService', () => {
  let service: FacilitiesService;

  const mockPrismaService = {
    facility: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    court: {
      create: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FacilitiesService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    service = module.get<FacilitiesService>(FacilitiesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('filters public facilities to APPROVED only', async () => {
    mockPrismaService.facility.findMany.mockResolvedValue([]);
    await service.getPublicFacilities();
    expect(mockPrismaService.facility.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { approvalStatus: 'APPROVED' },
      }),
    );
  });

  it('approves a pending facility and rejects duplicate approval', async () => {
    mockPrismaService.facility.findUnique.mockResolvedValueOnce({
      id: 9,
      approvalStatus: 'PENDING',
    });
    mockPrismaService.facility.update.mockResolvedValueOnce({
      id: 9,
      approvalStatus: 'APPROVED',
      reviewedById: 1,
    });
    const res = await service.approveFacility(1, 9);
    expect(res.approvalStatus).toBe('APPROVED');

    mockPrismaService.facility.findUnique.mockResolvedValueOnce({
      id: 9,
      approvalStatus: 'APPROVED',
    });
    await expect(service.approveFacility(1, 9)).rejects.toThrow();
  });

  it('rejects a facility with reason and rejects duplicate rejection', async () => {
    mockPrismaService.facility.findUnique.mockResolvedValueOnce({
      id: 9,
      approvalStatus: 'PENDING',
    });
    mockPrismaService.facility.update.mockResolvedValueOnce({
      id: 9,
      approvalStatus: 'REJECTED',
      rejectionReason: 'Missing docs',
    });
    const res = await service.rejectFacility(1, 9, ' Missing docs ');
    expect(mockPrismaService.facility.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          approvalStatus: 'REJECTED',
          rejectionReason: 'Missing docs',
        }),
      }),
    );
    expect(res.approvalStatus).toBe('REJECTED');

    mockPrismaService.facility.findUnique.mockResolvedValueOnce({
      id: 9,
      approvalStatus: 'REJECTED',
    });
    await expect(service.rejectFacility(1, 9, 'Duplicate')).rejects.toThrow();
  });
  it('requires a meaningful rejection reason', async () => {
    await expect(service.rejectFacility(1, 9, ' ')).rejects.toThrow('rejection reason');
  });
  it('resubmits only a rejected facility owned by the caller', async () => {
    const updateMany = jest.fn().mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    (mockPrismaService.facility as any).updateMany = updateMany;
    await service.resubmit(2, 47);
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 47, ownerId: 2, approvalStatus: 'REJECTED' },
      data: { approvalStatus: 'PENDING', rejectionReason: null, reviewedAt: null, reviewedById: null },
    });
    await expect(service.resubmit(9, 47)).rejects.toThrow();
  });

});