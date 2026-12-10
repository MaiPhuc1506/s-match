import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OperatingHoursService } from '../facilities/operating-hours.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { ConfirmPaymentDto } from './dto/confirm-payment.dto';
import { GetAnalyticsQueryDto } from '../analytics/dto/get-analytics-query.dto';
import { vietnamTime } from './booking-time';
import { BookingStatus, PaymentStatus, Prisma } from '@prisma/client';

export const DEFAULT_HOURLY_PRICE = 80000;

export function calculateBookingPrice(start: Date, end: Date, hourlyPrice = DEFAULT_HOURLY_PRICE): number {
  const durationMs = end.getTime() - start.getTime();
  const durationHours = durationMs / (1000 * 60 * 60);
  return Math.round(durationHours * hourlyPrice);
}

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly operatingHoursService: OperatingHoursService,
  ) {}

  async create(userId: number, dto: CreateBookingDto) {
    const start = new Date(dto.startTime);
    const end = new Date(dto.endTime);

    // 1. Kiểm tra thời gian logic & không cho phép đặt ngày quá khứ
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      throw new BadRequestException('Thời gian bắt đầu hoặc kết thúc không hợp lệ');
    }
    if (start >= end) {
      throw new BadRequestException('Thời gian kết thúc phải diễn ra sau thời gian bắt đầu');
    }

    const now = new Date();
    if (start <= now) {
      throw new BadRequestException('Không thể đặt sân cho thời gian trong quá khứ');
    }

    const durationMinutes = (end.getTime() - start.getTime()) / (1000 * 60);
    if (durationMinutes < 30) {
      throw new BadRequestException('Thời gian đặt sân tối thiểu là 30 phút');
    }

    // Đơn đặt sân phải nằm trong cùng 1 ngày
    const endsAtMidnight = vietnamTime(end).time === '00:00' &&
      vietnamTime(new Date(end.getTime() - 1)).date === vietnamTime(start).date;
    if (vietnamTime(start).date !== vietnamTime(end).date && !endsAtMidnight) {
      throw new BadRequestException('Đơn đặt sân phải diễn ra trong cùng một ngày');
    }

    if (start.getUTCSeconds() || end.getUTCSeconds() || start.getUTCMilliseconds() || end.getUTCMilliseconds()) {
      throw new BadRequestException('Thời gian đặt sân phải theo phút tròn');
    }

    // 2. Sử dụng Prisma Transaction có Row Lock (pessimistic lock) để đảm bảo an toàn đồng thời
    return this.prisma.$transaction(async (tx) => {
      // Khóa bản ghi Court để tuần tự hóa các request đặt cùng sân này
      await tx.$queryRaw`SELECT id FROM "Court" WHERE id = ${dto.courtId} FOR UPDATE`;

      // Kiểm tra sân có tồn tại và đang hoạt động không
      const court = await tx.court.findUnique({
        where: { id: dto.courtId },
        include: { facility: true },
      });
      if (!court) {
        throw new NotFoundException(`Không tìm thấy sân với ID ${dto.courtId}`);
      }
      if (dto.facilityId !== undefined && court.facilityId !== dto.facilityId) {
        throw new BadRequestException('Sân không thuộc cơ sở đã chọn');
      }
      if (court.facility.approvalStatus !== 'APPROVED') {
        throw new ForbiddenException('Facility is not approved for booking');
      }
      if (court.status !== 'ACTIVE') {
        throw new BadRequestException('Sân hiện đang bảo trì hoặc ngừng hoạt động');
      }

      // 3. Kiểm tra giờ hoạt động của cơ sở
      const startInfo = vietnamTime(start);
      const endInfo = { ...vietnamTime(end), time: endsAtMidnight ? '24:00' : vietnamTime(end).time };

      const isWithinHours = await this.operatingHoursService.isWithinOperatingHours(
        court.facilityId,
        startInfo.dayOfWeek,
        startInfo.time,
        endInfo.time,
        tx,
      );

      if (!isWithinHours) {
        throw new BadRequestException('Khung giờ đặt sân nằm ngoài giờ hoạt động của cơ sở');
      }

      // 4. Chống Double-booking: Kiểm tra xung đột khung giờ
      const conflictingBooking = await tx.booking.findFirst({
        where: {
          courtId: dto.courtId,
          status: { in: [BookingStatus.CONFIRMED, BookingStatus.PENDING] },
          startTime: { lt: end },
          endTime: { gt: start },
        },
      });

      if (conflictingBooking) {
        throw new ConflictException(
          'Khung giờ này đã có người đặt trước. Vui lòng chọn khung giờ hoặc sân khác!',
        );
      }

      // 5. Giá được tính toán an toàn phía server
      const configured = await tx.timeSlot.findMany({
        where: { courtId: dto.courtId, dayOfWeek: startInfo.dayOfWeek, isActive: true,
          startTime: { lt: endInfo.time }, endTime: { gt: startInfo.time } },
        orderBy: { startTime: 'asc' },
      });
      let cursor = startInfo.time;
      let totalPrice = 0;
      for (const slot of configured) {
        const coveredStart = slot.startTime < startInfo.time ? startInfo.time : slot.startTime;
        const coveredEnd = slot.endTime > endInfo.time ? endInfo.time : slot.endTime;
        if (coveredStart !== cursor || coveredEnd <= cursor || !Number.isFinite(slot.price) || slot.price < 0) {
          throw new BadRequestException('Khung giờ đặt sân chưa có giá hợp lệ');
        }
        const minutes = (time: string) => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };
        totalPrice += slot.price * (minutes(coveredEnd) - minutes(coveredStart)) / (minutes(slot.endTime) - minutes(slot.startTime));
        cursor = coveredEnd;
      }
      if (!configured.length || cursor !== endInfo.time) {
        throw new BadRequestException('Khung giờ chưa được cấu hình hoặc đã ngừng nhận đặt');
      }

      // 6. Tạo Booking
      return tx.booking.create({
        data: {
          userId,
          courtId: dto.courtId,
          startTime: start,
          endTime: end,
          totalPrice,
          note: dto.note,
          status: BookingStatus.PENDING,
        },
        include: {
          court: {
            include: {
              facility: true,
            },
          },
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  }

  async findMyBookings(userId: number) {
    return this.prisma.booking.findMany({
      where: { userId },
      orderBy: { startTime: 'desc' },
      include: {
        match: { select: { id: true, status: true } },
        court: {
          include: {
            facility: true,
          },
        },
      },
    });
  }

  async findOwnerBookings(ownerId: number, query: GetAnalyticsQueryDto) {
    const start = query.startDate ? new Date(query.startDate) : undefined;
    const end = query.endDate ? new Date(query.endDate) : undefined;
    if (start && end && start >= end) throw new BadRequestException('Khoảng thời gian không hợp lệ');
    if (query.facilityId !== undefined) {
      const facility = await this.prisma.facility.findUnique({ where: { id: query.facilityId } });
      if (!facility) throw new NotFoundException('Không tìm thấy cơ sở');
      if (facility.ownerId !== ownerId) throw new ForbiddenException('Cơ sở không thuộc quyền quản lý của bạn');
    }
    return this.prisma.booking.findMany({
      where: {
        court: { facility: { ownerId, ...(query.facilityId !== undefined && { id: query.facilityId }) } },
        ...(start && { endTime: { gt: start } }),
        ...(end && { startTime: { lt: end } }),
      },
      orderBy: { startTime: 'asc' },
      include: {
        court: { include: { facility: true } },
        user: { select: { id: true, fullName: true } },
      },
    });
  }

  async findOne(id: number, currentUserId: number, currentUserRole: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id },
      include: {
        user: {
          select: { id: true, email: true, fullName: true, phone: true },
        },
        court: {
          include: {
            facility: true,
          },
        },
      },
    });

    if (!booking) {
      throw new NotFoundException(`Không tìm thấy đơn đặt sân ID ${id}`);
    }

    const isOwner = booking.court.facility.ownerId === currentUserId;
    const isBooker = booking.userId === currentUserId;
    const isAdmin = currentUserRole === 'ADMIN';

    if (!isBooker && !isOwner && !isAdmin) {
      throw new ForbiddenException('Bạn không có quyền xem đơn đặt sân này');
    }

    return booking;
  }

  async cancel(id: number, currentUserId: number, currentUserRole: string) {
    return this.prisma.$transaction(async (db) => {
    // Serialize with creation of a match linked to this booking.
    await db.$queryRaw`SELECT id FROM "Booking" WHERE id = ${id} FOR UPDATE`;
    const booking = await db.booking.findUnique({
      where: { id },
      include: {
        match: { select: { id: true, status: true } },
        court: {
          include: {
            facility: true,
          },
        },
      },
    });

    if (!booking) {
      throw new NotFoundException(`Không tìm thấy đơn đặt sân ID ${id}`);
    }

    const isOwner = booking.court.facility.ownerId === currentUserId;
    const isBooker = booking.userId === currentUserId;
    const isAdmin = currentUserRole === 'ADMIN';

    if (!isBooker && !isOwner && !isAdmin) {
      throw new ForbiddenException('Bạn không có quyền hủy đơn đặt sân này');
    }

    if (booking.status === BookingStatus.CANCELLED) {
      throw new BadRequestException('Đơn đặt sân này đã được hủy trước đó');
    }

    if (booking.status === BookingStatus.COMPLETED) {
      throw new BadRequestException('Không thể hủy đơn đặt sân đã hoàn tất');
    }

    // A player cannot release a court after play has started. Owners and admins
    // keep their existing management permissions through this shared endpoint.
    if (!isOwner && !isAdmin && booking.startTime <= new Date()) {
      throw new BadRequestException('Không thể hủy đơn đặt sân đã bắt đầu');
    }

    if (booking.match && booking.match.status !== 'CANCELLED' && booking.match.status !== 'COMPLETED') {
      await db.$queryRaw`SELECT id FROM "Match" WHERE id = ${booking.match.id} FOR UPDATE`;
      await db.match.updateMany({
        where: { id: booking.match.id, status: { notIn: ['CANCELLED', 'COMPLETED'] } },
        data: { status: 'CANCELLED' },
      });
    }
    return db.booking.update({
      where: { id },
      data: { status: BookingStatus.CANCELLED },
      include: {
        court: true,
      },
    });
    });
  }

  async confirmPayment(
    id: number,
    currentUserId: number,
    currentUserRole: string,
    dto?: ConfirmPaymentDto,
  ) {
    return this.prisma.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM "Booking" WHERE id = ${id} FOR UPDATE`;
      const booking = await db.booking.findUnique({
        where: { id },
        include: {
          court: { include: { facility: true } },
          user: { select: { id: true, fullName: true } },
        },
      });

      if (!booking) {
        throw new NotFoundException(`Không tìm thấy đơn đặt sân ID ${id}`);
      }

      const isOwner = booking.court.facility.ownerId === currentUserId;
      const isAdmin = currentUserRole === 'ADMIN';
      if (!isOwner && !isAdmin) {
        throw new ForbiddenException('Bạn không có quyền xác nhận thanh toán cho đơn đặt sân này');
      }

      if (booking.status === BookingStatus.CANCELLED) {
        throw new BadRequestException('Không thể xác nhận thanh toán cho đơn đặt sân đã hủy');
      }

      if (booking.status === BookingStatus.PENDING) {
        throw new BadRequestException('Đơn đặt sân đang chờ duyệt, vui lòng duyệt đơn trước khi xác nhận thanh toán');
      }

      if (booking.paymentStatus === PaymentStatus.PAID) {
        throw new ConflictException('Đơn đặt sân này đã được xác nhận thanh toán trước đó');
      }

      const note = dto?.paymentNote?.trim();
      return db.booking.update({
        where: { id },
        data: {
          paymentStatus: PaymentStatus.PAID,
          paidAt: new Date(),
          paymentConfirmedById: currentUserId,
          ...(note ? { paymentNote: note } : {}),
        },
        include: {
          court: { include: { facility: true } },
          user: { select: { id: true, fullName: true } },
        },
      });
    });
  }

  async approveBooking(id: number, currentUserId: number, currentUserRole: string) {
    return this.reviewPendingBooking(id, currentUserId, currentUserRole, BookingStatus.CONFIRMED);
  }

  async rejectBooking(id: number, currentUserId: number, currentUserRole: string) {
    return this.reviewPendingBooking(id, currentUserId, currentUserRole, BookingStatus.CANCELLED);
  }

  private async reviewPendingBooking(
    id: number,
    currentUserId: number,
    currentUserRole: string,
    targetStatus: BookingStatus,
  ) {
    return this.prisma.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM "Booking" WHERE id = ${id} FOR UPDATE`;
      const booking = await db.booking.findUnique({
        where: { id },
        include: {
          court: { include: { facility: true } },
          user: { select: { id: true, fullName: true } },
        },
      });

      if (!booking) {
        throw new NotFoundException(`Không tìm thấy đơn đặt sân ID ${id}`);
      }

      const isOwner = booking.court.facility.ownerId === currentUserId;
      const isAdmin = currentUserRole === 'ADMIN';
      if (!isOwner && !isAdmin) {
        throw new ForbiddenException('Bạn không có quyền duyệt đơn đặt sân này');
      }

      if (booking.status === BookingStatus.CONFIRMED && targetStatus === BookingStatus.CONFIRMED) {
        throw new ConflictException('Đơn đặt sân này đã được duyệt trước đó');
      }

      if (booking.status !== BookingStatus.PENDING) {
        throw new BadRequestException('Chỉ có thể xử lý đơn đặt sân đang ở trạng thái chờ duyệt');
      }

      return db.booking.update({
        where: { id },
        data: { status: targetStatus },
        include: {
          court: { include: { facility: true } },
          user: { select: { id: true, fullName: true } },
        },
      });
    });
  }
}
