import { RegisterDto } from '../auth/dto/register.dto';
import { BadRequestException, Body, Controller, ForbiddenException, Get, NotFoundException, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Role } from '../auth/roles.enum';
import { UsersService } from './users.service';

@ApiTags('users')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post('court-owners')
  @Roles(Role.ADMIN)
  createOwner(@Body() dto: RegisterDto) {
    return this.usersService.createCourtOwner(dto);
  }

  @Get()
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Admin lấy danh sách tất cả người dùng trong hệ thống' })
  @ApiResponse({ status: 200, description: 'Danh sách người dùng.' })
  @ApiResponse({ status: 401, description: 'Chưa xác thực hoặc token không hợp lệ.' })
  @ApiResponse({ status: 403, description: 'Chỉ ADMIN mới có quyền truy cập.' })
  async findAll() {
    return this.usersService.findAllForApi();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Xem thông tin chi tiết một người dùng theo ID' })
  @ApiResponse({ status: 200, description: 'Thông tin chi tiết người dùng.' })
  @ApiResponse({ status: 400, description: 'User ID không hợp lệ.' })
  @ApiResponse({ status: 401, description: 'Chưa xác thực hoặc token không hợp lệ.' })
  @ApiResponse({ status: 403, description: 'Không có quyền xem thông tin người dùng này.' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy người dùng.' })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: { user: { sub: number; role: string } },
  ) {
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
      throw new BadRequestException('User ID phải là số nguyên từ 1 đến 2147483647');
    }
    if (req.user.role !== Role.ADMIN && req.user.sub !== id) {
      throw new ForbiddenException('Bạn không có quyền xem người dùng này');
    }
    const record = await this.usersService.findByIdForApi(id);
    if (!record) {
      throw new NotFoundException(`User ${id} not found`);
    }
    return record;
  }

  @Patch(':id/ban')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Admin khóa tài khoản người dùng (Ban)' })
  banUser(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: { user: { sub: number } },
    @Body() body?: { reason?: string },
  ) {
    return this.usersService.banUser(Number(req.user.sub), id, body?.reason);
  }

  @Patch(':id/unban')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Admin mở khóa tài khoản người dùng (Unban)' })
  unbanUser(@Param('id', ParseIntPipe) id: number) {
    return this.usersService.unbanUser(id);
  }
}
