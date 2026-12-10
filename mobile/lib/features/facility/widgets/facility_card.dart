import '../../../core/theme/app_motion_widgets.dart';

import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:google_fonts/google_fonts.dart';

import 'package:mobile/core/theme/app_colors.dart';

import '../../court_map/facility_images.dart';
import '../../court_map/widgets/facility_gallery.dart';

class FacilityCardItem {
  final int id;
  final String name;
  final String address;
  final int courtCount;
  final String operatingHours;
  final bool isOpen;
  final String? contactPhone;
  final String? description;
  final double? latitude, longitude;
  final List<String> photos;

  const FacilityCardItem({
    required this.id,
    required this.name,
    required this.address,
    required this.courtCount,
    required this.operatingHours,
    this.isOpen = true,
    this.contactPhone,
    this.description,
    this.latitude,
    this.longitude,
    this.photos = const [],
  });
}

class FacilityCard extends StatelessWidget {
  final FacilityCardItem facility;
  final VoidCallback onTap;
  final VoidCallback? onEdit;
  final VoidCallback? onDelete;

  const FacilityCard({
    super.key,
    required this.facility,
    required this.onTap,
    this.onEdit,
    this.onDelete,
  });

  @override
  Widget build(BuildContext context) => AppReveal(
    key: ValueKey('facility-${facility.id}'),
    id: 'facility-${facility.id}',
    child: AppPressFeedback(
      child: Material(
        color: Colors.white,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: const BorderSide(color: AppColors.border),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                height: 60,
                child: Stack(
                  children: [
                    Positioned.fill(child: FacilityCover(facility: facility)),
                    Positioned(
                      right: 34,
                      top: 10,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 5,
                        ),
                        decoration: BoxDecoration(
                          color: facility.isOpen
                              ? const Color(0xFFDDF1E9)
                              : const Color(0xFFFFE2E0),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Text(
                          facility.isOpen ? 'Open' : 'Closed',
                          style: GoogleFonts.plusJakartaSans(
                            fontSize: 10,
                            color: facility.isOpen
                                ? AppColors.primary
                                : AppColors.linkAction,
                          ),
                        ),
                      ),
                    ),
                    if (onEdit != null || onDelete != null)
                      Positioned(
                        right: 0,
                        top: 0,
                        child: PopupMenuButton<String>(
                          tooltip: 'Facility actions',
                          icon: Container(
                            width: 30,
                            height: 30,
                            decoration: BoxDecoration(
                              color: AppColors.white.withValues(alpha: .92),
                              borderRadius: BorderRadius.circular(15),
                            ),
                            child: const Icon(
                              Icons.more_vert,
                              size: 18,
                              color: AppColors.primary,
                            ),
                          ),
                          onSelected: (v) {
                            if (v == 'edit') onEdit?.call();
                            if (v == 'delete') onDelete?.call();
                          },
                          itemBuilder: (_) => [
                            if (onEdit != null)
                              const PopupMenuItem(
                                value: 'edit',
                                child: Text('Edit facility'),
                              ),
                            if (onDelete != null)
                              const PopupMenuItem(
                                value: 'delete',
                                child: Text('Delete facility'),
                              ),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            facility.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: GoogleFonts.plusJakartaSans(
                              fontSize: 14,
                              height: 19 / 14,
                              fontWeight: FontWeight.w600,
                              color: AppColors.textDark,
                            ),
                          ),
                        ),
                        const Icon(
                          Icons.chevron_right,
                          size: 20,
                          color: AppColors.primary,
                        ),
                      ],
                    ),
                    const SizedBox(height: 3),
                    Row(
                      children: [
                        const Icon(
                          Icons.location_on_outlined,
                          size: 14,
                          color: AppColors.primary,
                        ),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            facility.address,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: GoogleFonts.plusJakartaSans(
                              fontSize: 10,
                              height: 1.4,
                              color: AppColors.textSecondary,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Expanded(
                          child: Padding(
                            padding: const EdgeInsets.only(left: 22),
                            child: Text(
                              '${facility.courtCount} ${facility.courtCount == 1 ? 'Court' : 'Courts'}',
                              style: GoogleFonts.plusJakartaSans(
                                fontSize: 10,
                                color: AppColors.textSecondary,
                              ),
                            ),
                          ),
                        ),
                        const Icon(
                          Icons.access_time,
                          size: 14,
                          color: AppColors.primary,
                        ),
                        const SizedBox(width: 6),
                        Flexible(
                          child: Text(
                            facility.isOpen
                                ? 'Open until ${facility.operatingHours.split('-').last.trim()}'
                                : 'Closed today',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: GoogleFonts.plusJakartaSans(
                              fontSize: 10,
                              color: AppColors.textSecondary,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

/// Uses the same facility-specific cover as Player discovery and details.
class FacilityCover extends StatelessWidget {
  const FacilityCover({super.key, required this.facility});
  final FacilityCardItem facility;

  @override
  Widget build(BuildContext context) {
    final photos = FacilityImages.resolve(
      name: facility.name,
      address: facility.address,
      photos: facility.photos,
    );
    if (photos.isEmpty) {
      return ColoredBox(
        color: AppColors.mintBackground,
        child: Center(
          child: SvgPicture.asset(
            'assets/icons/sprint4_court_thumbnail.svg',
            fit: BoxFit.contain,
            excludeFromSemantics: true,
          ),
        ),
      );
    }
    return FacilityPhoto(photos.first, key: ValueKey(photos.first));
  }
}
