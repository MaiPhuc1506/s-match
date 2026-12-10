import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:mobile/features/booking/screens/booking_success_screen.dart';
import 'package:mobile/features/dashboard/data/dashboard_repository.dart';
import 'package:mobile/features/dashboard/widgets/dashboard_charts.dart';
import 'package:mobile/features/dashboard/widgets/dashboard_widgets.dart';

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  testWidgets('live user growth never displays illustrative SVG data', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: DashboardTrendChart(
            palette: const DashboardPalette(DashboardRole.admin),
            period: '6 Months',
            onPeriod: () {},
            growth: true,
            live: true,
            series: const [],
          ),
        ),
      ),
    );
    expect(
      find.text('Historical user growth data is not available yet.'),
      findsOneWidget,
    );
    expect(find.text('6 Months'), findsOneWidget);
  });

  testWidgets('live court chart reflects status counts and empty data', (
    tester,
  ) async {
    DashboardCourtUtilization court(int id, String status) =>
        DashboardCourtUtilization(
          courtId: id,
          courtName: 'Court $id',
          facilityId: 1,
          facilityName: 'Venue',
          status: status,
          bookingCount: 0,
          revenue: 0,
          bookedHours: 0,
          availableHours: 0,
          utilizationRate: null,
        );
    Widget chart(List<DashboardCourtUtilization> courts) => MaterialApp(
      home: Scaffold(
        body: DashboardStatusChart(
          palette: const DashboardPalette(DashboardRole.admin),
          courts: courts,
          totalCourts: courts.length,
          live: true,
        ),
      ),
    );
    await tester.pumpWidget(
      chart([court(1, 'ACTIVE'), court(2, 'ACTIVE'), court(3, 'MAINTENANCE')]),
    );
    await tester.pumpAndSettle();
    expect(find.text('Court Operational Status'), findsOneWidget);
    expect(find.text('2 (67%)'), findsOneWidget);
    expect(find.text('1 (33%)'), findsOneWidget);
    expect(find.text('0 (0%)'), findsOneWidget);
    expect(find.text('Maintenance'), findsOneWidget);
    await tester.pumpWidget(chart([]));
    await tester.pumpAndSettle();
    expect(
      find.text('Court status data is not available yet.'),
      findsOneWidget,
    );
  });

  testWidgets('pending unpaid booking is not presented as paid and confirmed', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: BookingSuccessScreen(
          bookingStatus: 'PENDING',
          paymentStatus: 'UNPAID',
        ),
      ),
    );
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('Booking Requested!'), findsOneWidget);
    expect(
      find.text('Your booking is awaiting court owner approval.'),
      findsOneWidget,
    );
    expect(find.text('Total Due'), findsOneWidget);
    expect(find.text('Total Paid'), findsNothing);
  });
}
