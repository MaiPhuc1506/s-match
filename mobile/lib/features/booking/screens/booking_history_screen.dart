import 'dart:async';

import '../services/live_booking_service.dart';
import '../../court_map/facility_images.dart';
import '../../../core/theme/app_motion_widgets.dart';

import 'package:dio/dio.dart';

import '../../../core/network/api_client.dart';
import '../../../core/theme/app_motion.dart';
import 'booking_detail_screen.dart';
import '../../match/screens/open_match_setup_screen.dart';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../booking_theme.dart';

import 'package:mobile/features/navigation/player_bottom_navigation.dart';

enum BookingStatus { upcoming, completed, cancelled }

DateTime? parseBookingTime(Object? value) =>
    DateTime.tryParse(value?.toString() ?? '');

BookingStatus classifyBookingStatus(
  String persistedStatus,
  Object? endTime,
  DateTime now,
) {
  if (persistedStatus == 'CANCELLED') return BookingStatus.cancelled;
  if (persistedStatus == 'COMPLETED') return BookingStatus.completed;
  final end = parseBookingTime(endTime);
  return end != null && !end.isAfter(now)
      ? BookingStatus.completed
      : BookingStatus.upcoming;
}

class BookingHistoryItem {
  final Map<String, dynamic>? source;
  final String id;
  final String facilityName;
  final String courtName;
  final String dateTimeText;
  final String priceText;
  final BookingStatus status;

  const BookingHistoryItem({
    this.source,
    required this.id,
    required this.facilityName,
    required this.courtName,
    required this.dateTimeText,
    required this.priceText,
    required this.status,
  });
}

class BookingHistoryScreen extends StatefulWidget {
  final bool live;
  final List<BookingHistoryItem>? demoBookings;
  final PlayerNavTab originTab;
  final ValueChanged<BookingHistoryItem>? onSelectBooking;
  final VoidCallback? onNavigateHome;
  final VoidCallback? onNavigateMap;
  final VoidCallback? onNavigateMatch;
  final VoidCallback? onNavigateFeedback;
  final VoidCallback? onNavigateProfile;

  const BookingHistoryScreen({
    super.key,
    this.live = false,
    this.demoBookings,
    this.originTab = PlayerNavTab.map,
    this.onSelectBooking,
    this.onNavigateHome,
    this.onNavigateMap,
    this.onNavigateMatch,
    this.onNavigateFeedback,
    this.onNavigateProfile,
  });

  @override
  State<BookingHistoryScreen> createState() => _BookingHistoryScreenState();
}

class _BookingHistoryScreenState extends State<BookingHistoryScreen> {
  int _activeTabIndex = 0; // 0: Upcoming, 1: Completed, 2: Cancelled
  Timer? _endBoundaryTimer;

  // Dữ liệu mẫu chuẩn 4 card của Figma
  List<BookingHistoryItem> _allBookings = const [
    BookingHistoryItem(
      id: '#SM20260920001',
      facilityName: 'Sunrise Badminton Club',
      courtName: 'Sân 3 · Indoor Court',
      dateTimeText: 'Sun, 20 Sep 2026 · 19:00 – 19:30',
      priceText: '100,000 VND',
      status: BookingStatus.upcoming,
    ),
    BookingHistoryItem(
      id: '#SM20260926002',
      facilityName: 'District 9 Badminton Arena',
      courtName: 'Sân 1 · Standard Court',
      dateTimeText: 'Sat, 26 Sep 2026 · 18:00 – 19:00',
      priceText: '160,000 VND',
      status: BookingStatus.upcoming,
    ),
    BookingHistoryItem(
      id: '#SM20260918003',
      facilityName: 'Thu Duc Sport Center',
      courtName: 'Sân 2 · Premium Court',
      dateTimeText: 'Fri, 18 Sep 2026 · 17:00 – 18:30',
      priceText: '180,000 VND',
      status: BookingStatus.completed,
    ),
    BookingHistoryItem(
      id: '#SM20260913004',
      facilityName: 'Sunrise Badminton Club',
      courtName: 'Sân 5 · Indoor Court',
      dateTimeText: 'Sun, 13 Sep 2026 · 20:00 – 21:00',
      priceText: '100,000 VND',
      status: BookingStatus.cancelled,
    ),
  ];

  String _date(Object? raw) {
    final instant = parseBookingTime(raw);
    if (instant == null) return '—';
    final d = instant.toUtc().add(const Duration(hours: 7));
    return '${d.day}/${d.month}/${d.year}';
  }

  String _time(Object? raw) {
    final instant = parseBookingTime(raw);
    if (instant == null) return '—';
    final d = instant.toUtc().add(const Duration(hours: 7));
    return '${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}';
  }

  bool _loading = false;
  String? _error;
  @override
  void initState() {
    super.initState();
    if (widget.demoBookings != null) {
      _allBookings = List.of(widget.demoBookings!);
    } else if (widget.live) {
      _allBookings = [];
      _loadBookings();
    }
  }

  @override
  void dispose() {
    _endBoundaryTimer?.cancel();
    super.dispose();
  }

  BookingStatus _categoryFor(BookingHistoryItem booking, DateTime now) {
    final source = booking.source;
    return source == null
        ? booking.status
        : classifyBookingStatus(
            source['status']?.toString() ?? '',
            source['endTime'],
            now,
          );
  }

  void _scheduleNextEndBoundary() {
    _endBoundaryTimer?.cancel();
    final now = DateTime.now();
    final futureEnds = _allBookings
        .where(
          (booking) => _categoryFor(booking, now) == BookingStatus.upcoming,
        )
        .map((booking) => parseBookingTime(booking.source?['endTime']))
        .whereType<DateTime>()
        .where((end) => end.isAfter(now))
        .toList();
    if (futureEnds.isEmpty) return;
    futureEnds.sort();
    _endBoundaryTimer = Timer(futureEnds.first.difference(now), () {
      if (!mounted) return;
      setState(() {});
      _scheduleNextEndBoundary();
    });
  }

  String _duration(Object? start, Object? end) {
    final from = parseBookingTime(start);
    final to = parseBookingTime(end);
    return from == null || to == null
        ? '—'
        : '${to.difference(from).inMinutes} minutes';
  }

  Future<void> _loadBookings() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final client = ApiClient.instance;
    final token = client.token;
    try {
      if (token == null) {
        throw Exception('Please sign in to view your bookings.');
      }
      final response = await client.dio.get(
        '/bookings/my',
        options: Options(extra: {'expectedAuthToken': token}),
      );
      if (token != client.token) {
        throw Exception('Session changed. Please reopen your bookings.');
      }
      final items = (response.data as List).map((raw) {
        final b = Map<String, dynamic>.from(raw as Map);
        final court = b['court'] as Map;
        final facility = court['facility'] as Map;
        final photos = FacilityImages.resolve(
          name: facility['name']?.toString() ?? '',
          address: facility['address']?.toString() ?? '',
          photos:
              (facility['photos'] as List?)?.whereType<String>().toList() ??
              const [],
        );
        if (photos.isNotEmpty) b['photoAsset'] = photos.first;
        return BookingHistoryItem(
          source: b,
          id: '${b['id']}',
          facilityName: '${facility['name']}',
          courtName: '${court['name']}',
          dateTimeText:
              '${_date(b['startTime'])} · ${_time(b['startTime'])}–${_time(b['endTime'])}',
          priceText: '${b['totalPrice']} VND',
          status: classifyBookingStatus(
            b['status']?.toString() ?? '',
            b['endTime'],
            DateTime.now(),
          ),
        );
      }).toList();
      if (mounted) {
        setState(() => _allBookings = items);
        _scheduleNextEndBoundary();
      }
    } catch (_) {
      if (mounted) {
        setState(
          () => _error = token == null
              ? 'Please sign in to view your bookings.'
              : 'Could not load bookings. Please retry.',
        );
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  List<BookingHistoryItem> get _displayedBookings {
    final now = DateTime.now();
    switch (_activeTabIndex) {
      case 0:
        return _allBookings
            .where((b) => _categoryFor(b, now) == BookingStatus.upcoming)
            .toList();
      case 1:
        return _allBookings
            .where((b) => _categoryFor(b, now) == BookingStatus.completed)
            .toList();
      case 2:
        return _allBookings
            .where((b) => _categoryFor(b, now) == BookingStatus.cancelled)
            .toList();
      default:
        return _allBookings;
    }
  }

  @override
  Widget build(BuildContext context) {
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark,
      child: Scaffold(
        backgroundColor: BookingColors.background,
        body: SafeArea(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(24, 16, 24, 0),
                child: Row(
                  children: [
                    if (Navigator.canPop(context))
                      BackButton(onPressed: () => Navigator.pop(context)),
                    if (widget.live)
                      IconButton(
                        tooltip: 'Refresh bookings',
                        onPressed: _loading ? null : _loadBookings,
                        icon: const Icon(Icons.refresh),
                      ),
                    Expanded(
                      child: Text(
                        !widget.live || widget.demoBookings != null
                            ? 'Demo Bookings'
                            : 'My Bookings',
                        style: BookingTypography.inter(
                          fontSize: 22,
                          fontWeight: FontWeight.w700,
                          color: BookingColors.textDark,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),
              _buildTabs(),
              const SizedBox(height: 14),
              Expanded(
                child: _loading
                    ? const Center(child: CircularProgressIndicator())
                    : _error != null
                    ? Center(
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(_error!),
                            TextButton(
                              onPressed: _loadBookings,
                              child: const Text('Retry'),
                            ),
                          ],
                        ),
                      )
                    : _displayedBookings.isEmpty
                    ? const Center(child: Text('No bookings in this category.'))
                    : ListView.separated(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 24,
                          vertical: 4,
                        ),
                        itemCount: _displayedBookings.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 12),
                        itemBuilder: (context, index) {
                          final booking = _displayedBookings[index];
                          return AppReveal(
                            key: ValueKey(booking.id),
                            id: 'booking-${booking.id}',
                            delay: index.clamp(0, 3) * 90,
                            child: AppPressFeedback(
                              child: _buildBookingCard(booking),
                            ),
                          );
                        },
                      ),
              ),
            ],
          ),
        ),
        bottomNavigationBar: PlayerBottomNavigation(
          currentTab: widget.originTab,
          allowCurrentTabNavigation: true,
          onNavigateHome: widget.onNavigateHome,
          onNavigateMap: widget.onNavigateMap,
          onNavigateMatch: widget.onNavigateMatch,
          onNavigateFeedback: widget.onNavigateFeedback,
          onNavigateProfile: widget.onNavigateProfile,
        ),
      ),
    );
  }

  // 1. 3 Tab chọn trạng thái (Cao 26px)
  Widget _buildTabs() {
    final now = DateTime.now();
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      padding: const EdgeInsets.symmetric(horizontal: 24),
      child: Row(
        children: [
          _buildTabButton(
            index: 0,
            title:
                'Upcoming (${_allBookings.where((b) => _categoryFor(b, now) == BookingStatus.upcoming).length})',
          ),
          const SizedBox(width: 8),
          _buildTabButton(index: 1, title: 'Past'),
          const SizedBox(width: 8),
          _buildTabButton(index: 2, title: 'Cancelled'),
        ],
      ),
    );
  }

  Widget _buildTabButton({required int index, required String title}) {
    final isActive = _activeTabIndex == index;
    return InkWell(
      onTap: () => setState(() => _activeTabIndex = index),
      borderRadius: BorderRadius.circular(13),
      child: AnimatedContainer(
        duration: AppMotion.duration(context, 180),
        curve: Curves.easeOutCubic,
        height: 26,
        padding: const EdgeInsets.symmetric(horizontal: 14),
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: isActive ? BookingColors.primary : BookingColors.cardBg,
          borderRadius: BorderRadius.circular(13),
          border: Border.all(
            color: isActive ? BookingColors.primary : BookingColors.border,
          ),
        ),
        child: Text(
          title,
          style: BookingTypography.inter(
            fontSize: 12,
            fontWeight: isActive ? FontWeight.w600 : FontWeight.w500,
            color: isActive ? Colors.white : BookingColors.textSecondary,
          ),
        ),
      ),
    );
  }

  // 2. Thẻ Booking Card (345×116, shadow nhẹ)
  Widget _buildBookingCard(BookingHistoryItem booking) {
    return InkWell(
      onTap: () async {
        if (widget.onSelectBooking != null) {
          widget.onSelectBooking!(booking);
        } else {
          await Navigator.of(context).push(
            AppMotion.route(
              BookingDetailScreen(
                bookingId: booking.id,
                startTime: parseBookingTime(booking.source?['startTime']),
                onOrganizeMatch:
                    widget.live &&
                        booking.source?['status'] == 'CONFIRMED' &&
                        booking.source?['match'] == null &&
                        (DateTime.tryParse('${booking.source?['startTime']}')
                                ?.isAfter(DateTime.now()) ??
                            false)
                    ? () async {
                        final navigator = Navigator.of(context);
                        await navigator.push(
                          AppMotion.route(
                            OpenMatchSetupScreen(
                              bookingId: int.parse(booking.id),
                              courtLabel:
                                  '${booking.facilityName} · ${booking.courtName}',
                              timeLabel: booking.dateTimeText,
                            ),
                            name: '/open-match-setup',
                          ),
                        );
                      }
                    : null,
                onCancelBooking:
                    widget.live &&
                        booking.source != null &&
                        [
                          'PENDING',
                          'CONFIRMED',
                        ].contains(booking.source!['status'])
                    ? () => LiveBookingService().cancel(int.parse(booking.id))
                    : null,
                photoAsset: booking.source?['photoAsset'] as String?,
                facilityName: booking.facilityName,
                courtName: booking.courtName,
                priceText: booking.priceText,
                address:
                    booking.source?['court']?['facility']?['address']
                        ?.toString() ??
                    '—',
                dateText: booking.source == null
                    ? booking.dateTimeText
                    : _date(booking.source!['startTime']),
                timeRange: booking.source == null
                    ? '—'
                    : '${_time(booking.source!['startTime'])}–${_time(booking.source!['endTime'])}',
                durationText: booking.source == null
                    ? '—'
                    : _duration(
                        booking.source!['startTime'],
                        booking.source!['endTime'],
                      ),
                courtType:
                    booking.source?['court']?['courtType']?.toString() ?? '—',
                statusText:
                    booking.source?['status']?.toString() ??
                    booking.status.name,
                paymentStatusText: booking.source?['paymentStatus']?.toString(),
                readOnly: widget.live || widget.demoBookings != null,
              ),
              name: '/booking-detail-preview',
            ),
          );
          if (mounted && widget.live) await _loadBookings();
        }
      },
      borderRadius: BorderRadius.circular(12),
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: BookingColors.cardBg,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: BookingColors.borderHistoryCard),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.06),
              offset: const Offset(0, 3),
              blurRadius: 8,
            ),
          ],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Hàng 1: Tên sân & Badge trạng thái
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Expanded(
                  child: Text(
                    booking.facilityName,
                    style: BookingTypography.inter(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: BookingColors.textDark,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                const SizedBox(width: 8),
                _buildStatusBadge(booking),
              ],
            ),
            const SizedBox(height: 4),
            // Hàng 2: Loại sân
            Text(
              booking.courtName,
              style: BookingTypography.inter(
                fontSize: 12,
                fontWeight: FontWeight.w400,
                color: BookingColors.textSecondary,
              ),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
            const SizedBox(height: 8),
            // Hàng 3: Thời gian & Giá tiền
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Expanded(
                  child: Row(
                    children: [
                      SvgPicture.asset(
                        BookingIcons.clock,
                        width: 14,
                        height: 14,
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          booking.dateTimeText,
                          style: BookingTypography.inter(
                            fontSize: 11,
                            fontWeight: FontWeight.w500,
                            color: BookingColors.textSecondary,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                Row(
                  children: [
                    Text(
                      booking.priceText,
                      style: BookingTypography.inter(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: BookingColors.primary,
                      ),
                    ),
                    const SizedBox(width: 4),
                    SvgPicture.asset(
                      BookingIcons.chevronRight,
                      width: 14,
                      height: 14,
                      colorFilter: const ColorFilter.mode(
                        BookingColors.textSecondary,
                        BlendMode.srcIn,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  // Widget Badge trạng thái
  Widget _buildStatusBadge(BookingHistoryItem booking) {
    final status = _categoryFor(booking, DateTime.now());
    Color bg;
    Color text;
    String label;

    switch (status) {
      case BookingStatus.upcoming:
        bg = BookingColors.badgeUpcomingBg;
        text = BookingColors.badgeUpcomingText;
        label = 'Upcoming';
        break;
      case BookingStatus.completed:
        bg = BookingColors.badgeCompletedBg;
        text = BookingColors.badgeCompletedText;
        label = 'Completed';
        break;
      case BookingStatus.cancelled:
        bg = BookingColors.badgeCancelledBg;
        text = BookingColors.badgeCancelledText;
        label = 'Cancelled';
        break;
    }

    final persistedStatus = booking.source?['status']?.toString().toUpperCase();
    if (persistedStatus == 'CONFIRMED') label = 'Confirmed';
    if (persistedStatus == 'PENDING') label = 'Pending';

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(10),
      ),
      child: Text(
        label,
        style: BookingTypography.inter(
          fontSize: 11,
          fontWeight: FontWeight.w600,
          color: text,
        ),
      ),
    );
  }
}
