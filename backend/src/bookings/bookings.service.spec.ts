import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { BookingsService, DEFAULT_HOURLY_PRICE } from './bookings.service';
import { PrismaService } from '../prisma/prisma.service';
import { OperatingHoursService } from '../facilities/operating-hours.service';
import { BookingStatus, CourtStatus } from '@prisma/client';

describe('BookingsService', () => {
  let service: BookingsService;
  let prisma: any;
  let operatingHoursService: any;

  const mockCourt = {
    id: 1,
    facilityId: 10,
    name: 'Sân 1',
    status: CourtStatus.ACTIVE,
    facility: {
      id: 10,
      ownerId: 2,
      name: 'Sunrise Badminton',
      approvalStatus: 'APPROVED',
    },
  };

  beforeEach(async () => {
    prisma = {
      $transaction: jest.fn(async (cb) => cb(prisma)),
      $queryRaw: jest.fn().mockResolvedValue(1),
      court: {
        findUnique: jest.fn(),
      },
      facility: { findUnique: jest.fn() },
      match: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      timeSlot: { findMany: jest.fn().mockResolvedValue([{ startTime: '15:00', endTime: '17:00', price: 160000 }]) },
      booking: {
        create: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };

    operatingHoursService = {
      isWithinOperatingHours: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookingsService,
        { provide: PrismaService, useValue: prisma },
        { provide: OperatingHoursService, useValue: operatingHoursService },
      ],
    }).compile();

    service = module.get<BookingsService>(BookingsService);
  });

  describe('create', () => {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 5);
    const dateStr = futureDate.toISOString().slice(0, 10);
    const validStartTime = `${dateStr}T08:00:00.000Z`;
    const validEndTime = `${dateStr}T10:00:00.000Z`;

    it.each(['PENDING', 'REJECTED'])('blocks booking a %s facility before pricing or writes', async status => {
      prisma.court.findUnique.mockResolvedValue({ ...mockCourt, facility: { ...mockCourt.facility, approvalStatus: status } });
      await expect(service.create(1, { courtId: 1, startTime: validStartTime, endTime: validEndTime })).rejects.toThrow('Facility is not approved');
      expect(prisma.booking.create).not.toHaveBeenCalled();
    });
    it('books up to next midnight using the previous day 24:00 tariff', async () => {
      prisma.court.findUnique.mockResolvedValue(mockCourt);
      prisma.booking.findFirst.mockResolvedValue(null);
      prisma.timeSlot.findMany.mockResolvedValue([{startTime:'23:00',endTime:'24:00',price:90000}]);
      prisma.booking.create.mockImplementation(({data}: {data: any})=>data);
      const result = await service.create(1,{courtId:1,startTime:`${dateStr}T23:00:00+07:00`,endTime:`${dateStr}T24:00:00+07:00`});
      expect(result.totalPrice).toBe(90000);
      expect(operatingHoursService.isWithinOperatingHours).toHaveBeenCalledWith(10,expect.any(Number),'23:00','24:00',prisma);
    });
    it('uses the configured half-hour amount, not the hourly display rate', async () => {
      prisma.court.findUnique.mockResolvedValue(mockCourt);
      prisma.booking.findFirst.mockResolvedValue(null);
      prisma.timeSlot.findMany.mockResolvedValue([{startTime:'11:30',endTime:'12:00',price:35000,hourlyRate:70000}]);
      prisma.booking.create.mockImplementation(({data}: {data: any})=>data);
      const result=await service.create(1,{courtId:1,startTime:`${dateStr}T11:30:00+07:00`,endTime:`${dateStr}T12:00:00+07:00`});
      expect(result.totalPrice).toBe(35000);
    });
    it('should throw BadRequestException if startTime is invalid', async () => {
      await expect(
        service.create(1, {
          courtId: 1,
          startTime: 'invalid-date',
          endTime: validEndTime,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if startTime >= endTime', async () => {
      await expect(
        service.create(1, {
          courtId: 1,
          startTime: validEndTime,
          endTime: validStartTime,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if startTime is in the past', async () => {
      await expect(
        service.create(1, {
          courtId: 1,
          startTime: '2020-01-01T08:00:00.000Z',
          endTime: '2020-01-01T10:00:00.000Z',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if duration is under 30 minutes', async () => {
      const shortEnd = `${dateStr}T08:15:00.000Z`;
      await expect(
        service.create(1, {
          courtId: 1,
          startTime: validStartTime,
          endTime: shortEnd,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if booking spans multiple days', async () => {
      const nextDay = new Date(futureDate);
      nextDay.setDate(nextDay.getDate() + 1);
      const nextDateStr = nextDay.toISOString().slice(0, 10);

      await expect(
        service.create(1, {
          courtId: 1,
          startTime: `${dateStr}T23:00:00+07:00`,
          endTime: `${nextDateStr}T01:00:00+07:00`,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException if court does not exist', async () => {
      prisma.court.findUnique.mockResolvedValue(null);

      await expect(
        service.create(1, {
          courtId: 999,
          startTime: validStartTime,
          endTime: validEndTime,
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException if court is MAINTENANCE or INACTIVE', async () => {
      prisma.court.findUnique.mockResolvedValue({
        ...mockCourt,
        status: CourtStatus.MAINTENANCE,
      });

      await expect(
        service.create(1, {
          courtId: 1,
          startTime: validStartTime,
          endTime: validEndTime,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if booking is outside operating hours', async () => {
      prisma.court.findUnique.mockResolvedValue(mockCourt);
      operatingHoursService.isWithinOperatingHours.mockResolvedValue(false);

      await expect(
        service.create(1, {
          courtId: 1,
          startTime: validStartTime,
          endTime: validEndTime,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw ConflictException if conflicting booking exists', async () => {
      prisma.court.findUnique.mockResolvedValue(mockCourt);
      operatingHoursService.isWithinOperatingHours.mockResolvedValue(true);
      prisma.booking.findFirst.mockResolvedValue({
        id: 99,
        courtId: 1,
        status: BookingStatus.CONFIRMED,
      });

      await expect(
        service.create(1, {
          courtId: 1,
          startTime: validStartTime,
          endTime: validEndTime,
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('should successfully create booking with server-calculated price', async () => {
      prisma.court.findUnique.mockResolvedValue(mockCourt);
      operatingHoursService.isWithinOperatingHours.mockResolvedValue(true);
      prisma.booking.findFirst.mockResolvedValue(null);

      const expectedPrice = Math.round(2 * DEFAULT_HOURLY_PRICE);
      const createdBooking = {
        id: 100,
        userId: 1,
        courtId: 1,
        startTime: new Date(validStartTime),
        endTime: new Date(validEndTime),
        totalPrice: expectedPrice,
        status: BookingStatus.PENDING,
        court: mockCourt,
      };
      prisma.booking.create.mockResolvedValue(createdBooking);

      const result = await service.create(1, {
        courtId: 1,
        startTime: validStartTime,
        endTime: validEndTime,
        note: 'Test note',
      });

      expect(prisma.booking.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 1,
            courtId: 1,
            totalPrice: expectedPrice,
            status: BookingStatus.PENDING,
          }),
        }),
      );
      expect(result).toEqual(createdBooking);
    });

    it('uses configured whole-slot prices instead of the default hourly rate', async () => {
      prisma.court.findUnique.mockResolvedValue(mockCourt);
      prisma.timeSlot.findMany.mockResolvedValue([
        { startTime: '15:00', endTime: '16:00', price: 125000 },
        { startTime: '16:00', endTime: '17:00', price: 150000 },
      ]);
      await service.create(1, { courtId: 1, facilityId: 10, startTime: validStartTime, endTime: validEndTime });
      expect(prisma.booking.create.mock.calls[0][0].data.totalPrice).toBe(275000);
    });

    it('prices half-hour endpoints across two tariff bands', async () => {
      prisma.court.findUnique.mockResolvedValue(mockCourt);
      prisma.timeSlot.findMany.mockResolvedValue([
        { startTime: '15:00', endTime: '16:00', price: 120000 },
        { startTime: '16:00', endTime: '17:00', price: 160000 },
      ]);
      const start = new Date(validStartTime);
      start.setUTCMinutes(30);
      const end = new Date(validEndTime);
      end.setUTCMinutes(30);
      end.setUTCHours(end.getUTCHours() - 1);
      await service.create(1, { courtId: 1, startTime: start.toISOString(), endTime: end.toISOString() });
      expect(prisma.booking.create.mock.calls[0][0].data.totalPrice).toBe(140000);
    });

    it('rejects a court outside the selected facility', async () => {
      prisma.court.findUnique.mockResolvedValue(mockCourt);
      await expect(service.create(1, { courtId: 1, facilityId: 99, startTime: validStartTime, endTime: validEndTime })).rejects.toThrow(BadRequestException);
      expect(prisma.booking.create).not.toHaveBeenCalled();
    });

    it.each([{ slots: [] }, { slots: [{ startTime: '16:00', endTime: '17:00', price: 100000 }] }])('rejects missing or discontinuous pricing %j', async ({ slots }) => {
      prisma.court.findUnique.mockResolvedValue(mockCourt);
      prisma.timeSlot.findMany.mockResolvedValue(slots);
      await expect(service.create(1, { courtId: 1, startTime: validStartTime, endTime: validEndTime })).rejects.toThrow(BadRequestException);
      expect(prisma.booking.create).not.toHaveBeenCalled();
    });

    it('treats equivalent offsets as the same Vietnam business date and time', async () => {
      prisma.court.findUnique.mockResolvedValue(mockCourt);
      prisma.timeSlot.findMany.mockResolvedValue([{ startTime: '06:00', endTime: '08:00', price: 210000 }]);
      const tomorrow = new Date(futureDate.getTime() + 86400000).toISOString().slice(0, 10);
      await service.create(1, { courtId: 1, startTime: `${dateStr}T23:00:00Z`, endTime: `${tomorrow}T01:00:00Z` });
      expect(operatingHoursService.isWithinOperatingHours).toHaveBeenCalledWith(10, new Date(`${tomorrow}T00:00:00Z`).getUTCDay(), '06:00', '08:00', prisma);
      expect(prisma.booking.create.mock.calls[0][0].data.totalPrice).toBe(210000);
    });

    it('should handle concurrent requests: only one succeeds and the other fails with ConflictException', async () => {
      prisma.court.findUnique.mockResolvedValue(mockCourt);
      operatingHoursService.isWithinOperatingHours.mockResolvedValue(true);

      let existingBooking: any = null;
      let lockQueue = Promise.resolve();

      prisma.$transaction.mockImplementation(async (cb: any) => {
        const previousLock = lockQueue;
        let releaseLock: () => void;
        lockQueue = new Promise((resolve) => {
          releaseLock = resolve;
        });

        await previousLock;
        try {
          return await cb({
            $queryRaw: jest.fn().mockResolvedValue(1),
            court: { findUnique: jest.fn().mockResolvedValue(mockCourt) },
            timeSlot: { findMany: jest.fn().mockResolvedValue([{ startTime: '15:00', endTime: '17:00', price: 160000 }]) },
            booking: {
              findFirst: jest.fn().mockImplementation(async () => existingBooking),
              create: jest.fn().mockImplementation(async (args: any) => {
                existingBooking = { id: 101, ...args.data };
                return existingBooking;
              }),
            },
          });
        } finally {
          releaseLock!();
        }
      });

      const req1 = service.create(1, {
        courtId: 1,
        startTime: validStartTime,
        endTime: validEndTime,
      });

      const req2 = service.create(2, {
        courtId: 1,
        startTime: validStartTime,
        endTime: validEndTime,
      });

      const results = await Promise.allSettled([req1, req2]);

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected');

      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);

      const rejectedReason = (rejected[0] as PromiseRejectedResult).reason;
      expect(rejectedReason).toBeInstanceOf(ConflictException);
    });
  });

  describe('findMyBookings', () => {
    it('should return bookings for user', async () => {
      const mockList = [{ id: 1, userId: 5 }];
      prisma.booking.findMany.mockResolvedValue(mockList);

      const result = await service.findMyBookings(5);
      expect(prisma.booking.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 5 } }),
      );
      expect(result).toEqual(mockList);
    });
  });

  describe('findOwnerBookings', () => {
    it('always restricts the query to facilities owned by the requester', async () => {
      prisma.booking.findMany.mockResolvedValue([]);
      await service.findOwnerBookings(2, {});
      expect(prisma.booking.findMany.mock.calls[0][0].where.court.facility.ownerId).toBe(2);
    });
    it('rejects a facility owned by someone else', async () => {
      prisma.facility.findUnique.mockResolvedValue({ ownerId: 99 });
      await expect(service.findOwnerBookings(2, { facilityId: 10 })).rejects.toThrow(ForbiddenException);
      expect(prisma.booking.findMany).not.toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    const booking = {
      id: 10,
      userId: 5,
      court: {
        facility: {
          ownerId: 2,
        },
      },
    };

    it('should throw NotFoundException if booking does not exist', async () => {
      prisma.booking.findUnique.mockResolvedValue(null);
      await expect(service.findOne(999, 5, 'PLAYER')).rejects.toThrow(NotFoundException);
    });

    it('should return booking if user is the booker', async () => {
      prisma.booking.findUnique.mockResolvedValue(booking);
      const res = await service.findOne(10, 5, 'PLAYER');
      expect(res).toEqual(booking);
    });

    it('should return booking if user is facility owner', async () => {
      prisma.booking.findUnique.mockResolvedValue(booking);
      const res = await service.findOne(10, 2, 'COURT_OWNER');
      expect(res).toEqual(booking);
    });

    it('should return booking if user is ADMIN', async () => {
      prisma.booking.findUnique.mockResolvedValue(booking);
      const res = await service.findOne(10, 99, 'ADMIN');
      expect(res).toEqual(booking);
    });

    it('should throw ForbiddenException if user is another player', async () => {
      prisma.booking.findUnique.mockResolvedValue(booking);
      await expect(service.findOne(10, 6, 'PLAYER')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('cancel', () => {
    const activeBooking = {
      id: 10,
      userId: 5,
      status: BookingStatus.CONFIRMED,
      startTime: new Date(Date.now() + 60 * 60 * 1000),
      court: {
        facility: {
          ownerId: 2,
        },
      },
    };

    afterEach(() => jest.useRealTimers());

    it('rejects player cancellation at the exact start instant without writes', async () => {
      const startTime = new Date('2030-01-01T09:00:00.000Z');
      jest.useFakeTimers().setSystemTime(startTime);
      prisma.booking.findUnique.mockResolvedValue({ ...activeBooking, startTime });
      await expect(service.cancel(10, 5, 'PLAYER')).rejects.toThrow(BadRequestException);
      expect(prisma.booking.update).not.toHaveBeenCalled();
      expect(prisma.match.updateMany).not.toHaveBeenCalled();
    });

    it('rejects an expired pending booking through the direct service path', async () => {
      prisma.booking.findUnique.mockResolvedValue({
        ...activeBooking,
        status: BookingStatus.PENDING,
        startTime: new Date(Date.now() - 60 * 60 * 1000),
      });
      await expect(service.cancel(10, 5, 'PLAYER')).rejects.toThrow(BadRequestException);
      expect(prisma.booking.update).not.toHaveBeenCalled();
    });

    it('preserves owner cancellation of a started booking', async () => {
      prisma.booking.findUnique.mockResolvedValue({
        ...activeBooking,
        startTime: new Date(Date.now() - 60 * 60 * 1000),
      });
      prisma.booking.update.mockResolvedValue({ status: BookingStatus.CANCELLED });
      await service.cancel(10, 2, 'COURT_OWNER');
      expect(prisma.booking.update).toHaveBeenCalledTimes(1);
    });

    it('should throw NotFoundException if booking does not exist', async () => {
      prisma.booking.findUnique.mockResolvedValue(null);
      await expect(service.cancel(999, 5, 'PLAYER')).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if requester is not authorized', async () => {
      prisma.booking.findUnique.mockResolvedValue(activeBooking);
      await expect(service.cancel(10, 999, 'PLAYER')).rejects.toThrow(ForbiddenException);
    });

    it('should throw BadRequestException if booking is already CANCELLED', async () => {
      prisma.booking.findUnique.mockResolvedValue({
        ...activeBooking,
        status: BookingStatus.CANCELLED,
      });

      await expect(service.cancel(10, 5, 'PLAYER')).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if booking is COMPLETED', async () => {
      prisma.booking.findUnique.mockResolvedValue({
        ...activeBooking,
        status: BookingStatus.COMPLETED,
      });

      await expect(service.cancel(10, 5, 'PLAYER')).rejects.toThrow(BadRequestException);
    });

    it('should successfully cancel booking and update status to CANCELLED', async () => {
      prisma.booking.findUnique.mockResolvedValue(activeBooking);
      const updated = { ...activeBooking, status: BookingStatus.CANCELLED };
      prisma.booking.update.mockResolvedValue(updated);

      const result = await service.cancel(10, 5, 'PLAYER');
      expect(prisma.booking.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 10 },
          data: { status: BookingStatus.CANCELLED },
        }),
      );
      expect(result).toEqual(updated);
    });

    it('cancels an attached active match in the same transaction', async () => {
      prisma.booking.findUnique.mockResolvedValue({ ...activeBooking, match: { id: 21, status: 'OPEN' } });
      prisma.booking.update.mockResolvedValue({ ...activeBooking, status: BookingStatus.CANCELLED });
      await service.cancel(10, 5, 'PLAYER');
      expect(prisma.match.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: 21 }), data: { status: 'CANCELLED' } }));
      expect(prisma.$transaction).toHaveBeenCalled();
    });
  });

  describe('confirmPayment', () => {
    const unpaidBooking = {
      id: 10,
      userId: 5,
      status: BookingStatus.CONFIRMED,
      paymentStatus: 'UNPAID',
      totalPrice: 120000,
      court: { facility: { ownerId: 99 } },
    };

    it('allows facility owner to confirm pay-at-court payment once', async () => {
      prisma.booking.findUnique.mockResolvedValue(unpaidBooking);
      const paid = { ...unpaidBooking, paymentStatus: 'PAID' };
      prisma.booking.update.mockResolvedValue(paid);

      const res = await service.confirmPayment(10, 99, 'COURT_OWNER', { paymentNote: 'Cash' });
      expect(res.paymentStatus).toBe('PAID');
      expect(prisma.booking.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 10 },
          data: expect.objectContaining({
            paymentStatus: 'PAID',
            paymentConfirmedById: 99,
            paymentNote: 'Cash',
          }),
        }),
      );
    });

    it('forbids unrelated users or non-owners from confirming payment', async () => {
      prisma.booking.findUnique.mockResolvedValue(unpaidBooking);
      await expect(service.confirmPayment(10, 5, 'PLAYER')).rejects.toThrow(ForbiddenException);
      await expect(service.confirmPayment(10, 77, 'COURT_OWNER')).rejects.toThrow(ForbiddenException);
    });

    it('rejects payment confirmation on cancelled bookings', async () => {
      prisma.booking.findUnique.mockResolvedValue({ ...unpaidBooking, status: BookingStatus.CANCELLED });
      await expect(service.confirmPayment(10, 99, 'COURT_OWNER')).rejects.toThrow(BadRequestException);
    });

    it('prevents duplicate revenue by rejecting already PAID bookings with ConflictException', async () => {
      prisma.booking.findUnique.mockResolvedValue({ ...unpaidBooking, paymentStatus: 'PAID' });
      await expect(service.confirmPayment(10, 99, 'COURT_OWNER')).rejects.toThrow(ConflictException);
    });

    it('rejects payment confirmation on PENDING bookings until approved', async () => {
      prisma.booking.findUnique.mockResolvedValue({ ...unpaidBooking, status: BookingStatus.PENDING });
      await expect(service.confirmPayment(10, 99, 'COURT_OWNER')).rejects.toThrow(BadRequestException);
    });
  });

  describe('approveBooking & rejectBooking', () => {
    const pendingBooking = {
      id: 20,
      userId: 5,
      status: BookingStatus.PENDING,
      court: { facility: { ownerId: 99 } },
    };

    it('allows facility owner to approve PENDING booking to CONFIRMED', async () => {
      prisma.booking.findUnique.mockResolvedValue(pendingBooking);
      prisma.booking.update.mockResolvedValue({ ...pendingBooking, status: BookingStatus.CONFIRMED });
      const res = await service.approveBooking(20, 99, 'COURT_OWNER');
      expect(res.status).toBe(BookingStatus.CONFIRMED);
    });

    it('allows facility owner to reject PENDING booking to CANCELLED', async () => {
      prisma.booking.findUnique.mockResolvedValue(pendingBooking);
      prisma.booking.update.mockResolvedValue({ ...pendingBooking, status: BookingStatus.CANCELLED });
      const res = await service.rejectBooking(20, 99, 'COURT_OWNER');
      expect(res.status).toBe(BookingStatus.CANCELLED);
    });

    it('forbids non-owner from approving or rejecting', async () => {
      prisma.booking.findUnique.mockResolvedValue(pendingBooking);
      await expect(service.approveBooking(20, 77, 'COURT_OWNER')).rejects.toThrow(ForbiddenException);
      await expect(service.rejectBooking(20, 5, 'PLAYER')).rejects.toThrow(ForbiddenException);
    });

    it('throws ConflictException when approving an already CONFIRMED booking', async () => {
      prisma.booking.findUnique.mockResolvedValue({ ...pendingBooking, status: BookingStatus.CONFIRMED });
      await expect(service.approveBooking(20, 99, 'COURT_OWNER')).rejects.toThrow(ConflictException);
    });
  });
});
