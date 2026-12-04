import { FacilityReadGuard } from './facility-read.guard';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { FacilitiesService } from './facilities.service';
import { CreateFacilityDto } from './dto/create-facility.dto';
import { CreateCourtDto } from './dto/create-court.dto';
import { UpdateFacilityDto } from './dto/update-facility.dto';
import { UpdateCourtDto } from './dto/update-court.dto';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '../auth/roles.enum';

@ApiTags('Facilities (Court Management)')
@Controller('facilities')
export class FacilitiesController {
  constructor(private readonly facilitiesService: FacilitiesService) {}

  /* ── Facility CRUD ─────────────────────────────── */

  @Post()
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  @ApiOperation({ summary: 'Chủ sân tạo cơ sở sân thể thao mới' })
  @ApiResponse({ status: 201, description: 'Tạo cơ sở thành công.' })
  @ApiResponse({ status: 403, description: 'Không có quyền (Chỉ COURT_OWNER/ADMIN).' })
  createFacility(@Req() req: any, @Body() dto: CreateFacilityDto) {
    const ownerId = Number(req.user.sub);
    return this.facilitiesService.createFacility(ownerId, dto, req.user.role);
  }

  @Get('admin/all')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Admin lấy toàn bộ cơ sở kèm trạng thái duyệt' })
  getAllFacilitiesForAdmin() {
    return this.facilitiesService.getAllFacilitiesForAdmin();
  }

  @Patch(':id/approve')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Admin duyệt cơ sở (APPROVED)' })
  approveFacility(@Req() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.facilitiesService.approveFacility(Number(req.user.sub), id);
  }

  @Patch(':id/reject')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Admin từ chối cơ sở (REJECTED)' })
  rejectFacility(
    @Req() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() body?: { reason?: string },
  ) {
    return this.facilitiesService.rejectFacility(Number(req.user.sub), id, body?.reason);
  }

  @Get('my')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  @ApiOperation({ summary: 'Chủ sân lấy danh sách các cơ sở do mình quản lý' })
  @ApiResponse({ status: 200, description: 'Danh sách cơ sở của chủ sân.' })
  getMyFacilities(@Req() req: any) {
    const ownerId = Number(req.user.sub);
    return this.facilitiesService.getMyFacilities(ownerId);
  }

  @Get()
  @ApiOperation({ summary: 'Danh sách cơ sở và trạng thái sân (Public)' })
  getPublicFacilities() {
    return this.facilitiesService.getPublicFacilities();
  }

  @Get(':id')
  @UseGuards(FacilityReadGuard)
  @ApiOperation({ summary: 'Xem chi tiết cơ sở và danh sách sân con (Public)' })
  @ApiResponse({ status: 200, description: 'Thông tin chi tiết cơ sở.' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy cơ sở.' })
  getFacilityById(@Param('id', ParseIntPipe) id: number) {
    return this.facilitiesService.getFacilityById(id);
  }

  @Patch(':id/resubmit')
  @UseGuards(RolesGuard)
  @Roles(Role.OWNER)
  resubmit(@Req() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.facilitiesService.resubmit(Number(req.user.sub), id);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  @ApiOperation({ summary: 'Chủ sân cập nhật thông tin cơ sở' })
  @ApiResponse({ status: 200, description: 'Cập nhật cơ sở thành công.' })
  @ApiResponse({ status: 403, description: 'Không có quyền cập nhật cơ sở này.' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy cơ sở.' })
  updateFacility(
    @Req() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateFacilityDto,
  ) {
    const ownerId = Number(req.user.sub);
    return this.facilitiesService.updateFacility(ownerId, id, dto, req.user.role);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  @ApiOperation({ summary: 'Chủ sân xóa cơ sở (cascade xóa tất cả sân con)' })
  @ApiResponse({ status: 200, description: 'Xóa cơ sở thành công.' })
  @ApiResponse({ status: 403, description: 'Không có quyền xóa cơ sở này.' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy cơ sở.' })
  deleteFacility(@Req() req: any, @Param('id', ParseIntPipe) id: number) {
    const ownerId = Number(req.user.sub);
    return this.facilitiesService.deleteFacility(ownerId, id, req.user.role);
  }

  /* ── Court CRUD ────────────────────────────────── */

  @Post(':id/courts')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  @ApiOperation({ summary: 'Chủ sân thêm sân cầu lông con vào cơ sở' })
  @ApiResponse({ status: 201, description: 'Thêm sân con thành công.' })
  @ApiResponse({ status: 403, description: 'Không có quyền can thiệp vào cơ sở này.' })
  addCourt(
    @Req() req: any,
    @Param('id', ParseIntPipe) facilityId: number,
    @Body() dto: CreateCourtDto,
  ) {
    const ownerId = Number(req.user.sub);
    return this.facilitiesService.addCourt(ownerId, facilityId, dto, req.user.role);
  }

  @Patch(':id/courts/:courtId')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  @ApiOperation({ summary: 'Chủ sân cập nhật thông tin sân con' })
  @ApiResponse({ status: 200, description: 'Cập nhật sân thành công.' })
  @ApiResponse({ status: 403, description: 'Không có quyền cập nhật sân này.' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy sân.' })
  updateCourt(
    @Req() req: any,
    @Param('id', ParseIntPipe) facilityId: number,
    @Param('courtId', ParseIntPipe) courtId: number,
    @Body() dto: UpdateCourtDto,
  ) {
    const ownerId = Number(req.user.sub);
    return this.facilitiesService.updateCourt(ownerId, facilityId, courtId, dto, req.user.role);
  }

  @Delete(':id/courts/:courtId')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  @ApiOperation({ summary: 'Chủ sân xóa sân con khỏi cơ sở' })
  @ApiResponse({ status: 200, description: 'Xóa sân thành công.' })
  @ApiResponse({ status: 403, description: 'Không có quyền xóa sân này.' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy sân.' })
  deleteCourt(
    @Req() req: any,
    @Param('id', ParseIntPipe) facilityId: number,
    @Param('courtId', ParseIntPipe) courtId: number,
  ) {
    const ownerId = Number(req.user.sub);
    return this.facilitiesService.deleteCourt(ownerId, facilityId, courtId, req.user.role);
  }
}
