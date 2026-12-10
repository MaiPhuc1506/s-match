import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/booking/screens/booking_detail_screen.dart';
import 'package:mobile/features/booking/screens/booking_history_screen.dart';

void main() {
  final now = DateTime.utc(2026, 12, 10, 12);

  test(
    'booking category uses end instant without changing persisted status',
    () {
      final future = now.add(const Duration(minutes: 1)).toIso8601String();
      final past = now.subtract(const Duration(minutes: 1)).toIso8601String();
      expect(
        classifyBookingStatus('CONFIRMED', future, now),
        BookingStatus.upcoming,
      );
      expect(
        classifyBookingStatus('PENDING', future, now),
        BookingStatus.upcoming,
      );
      expect(
        classifyBookingStatus('CONFIRMED', past, now),
        BookingStatus.completed,
      );
      expect(
        classifyBookingStatus('PENDING', past, now),
        BookingStatus.completed,
      );
      expect(
        classifyBookingStatus('COMPLETED', future, now),
        BookingStatus.completed,
      );
      expect(
        classifyBookingStatus('CANCELLED', future, now),
        BookingStatus.cancelled,
      );
      expect(
        classifyBookingStatus('CONFIRMED', now.toIso8601String(), now),
        BookingStatus.completed,
      );
      expect(
        classifyBookingStatus('PENDING', null, now),
        BookingStatus.upcoming,
      );
      expect(
        classifyBookingStatus('PENDING', 'invalid', now),
        BookingStatus.upcoming,
      );
      expect(
        classifyBookingStatus('CONFIRMED', '2026-12-10T19:00:00+07:00', now),
        BookingStatus.completed,
      );
    },
  );

  testWidgets(
    'History counts use temporal category while badges keep backend status',
    (tester) async {
      BookingHistoryItem item(String id, String status, DateTime end) =>
          BookingHistoryItem(
            id: id,
            source: {'status': status, 'endTime': end.toIso8601String()},
            facilityName: 'Facility $id',
            courtName: 'Court $id',
            dateTimeText: 'Date $id',
            priceText: '40,000 VND',
            status: BookingStatus.upcoming,
          );
      final future = DateTime.now().add(const Duration(days: 1));
      final past = DateTime.now().subtract(const Duration(days: 1));
      await tester.pumpWidget(
        MaterialApp(
          home: BookingHistoryScreen(
            demoBookings: [
              item('1', 'CONFIRMED', future),
              item('2', 'PENDING', future),
              item('3', 'CONFIRMED', past),
              item('4', 'PENDING', past),
            ],
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Upcoming (2)'), findsOneWidget);
      expect(find.text('Facility 1'), findsOneWidget);
      expect(find.text('Facility 3'), findsNothing);
      await tester.tap(find.text('Past'));
      await tester.pumpAndSettle();
      expect(find.text('Facility 3'), findsOneWidget);
      expect(find.text('Facility 4'), findsOneWidget);
      expect(find.text('Confirmed'), findsOneWidget);
      expect(find.text('Pending'), findsOneWidget);
    },
  );

  testWidgets('started booking keeps CONFIRMED label and hides cancellation', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: BookingDetailScreen(
          readOnly: true,
          statusText: 'CONFIRMED',
          startTime: DateTime.now().subtract(const Duration(minutes: 1)),
          onCancelBooking: () async => fail('Started booking must not cancel'),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('CONFIRMED'), findsWidgets);
    expect(find.text('Cancel Booking'), findsNothing);
  });

  testWidgets(
    'cancellation disappears at exact start while detail stays open',
    (tester) async {
      var clock = DateTime.utc(2030, 1, 1, 8);
      final start = clock.add(const Duration(minutes: 1));
      await tester.pumpWidget(
        MaterialApp(
          home: BookingDetailScreen(
            readOnly: true,
            statusText: 'PENDING',
            startTime: start,
            now: () => clock,
            onCancelBooking: () async =>
                fail('Started booking must not cancel'),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Cancel Booking'), findsOneWidget);
      clock = start;
      await tester.pump(const Duration(minutes: 1));
      await tester.pumpAndSettle();
      expect(find.text('Cancel Booking'), findsNothing);
      expect(find.text('PENDING'), findsWidgets);
    },
  );

  testWidgets('open confirmation cannot submit after booking starts', (
    tester,
  ) async {
    var clock = DateTime.utc(2030, 1, 1, 8);
    final start = clock.add(const Duration(minutes: 1));
    var calls = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: BookingDetailScreen(
          readOnly: true,
          statusText: 'CONFIRMED',
          startTime: start,
          now: () => clock,
          onCancelBooking: () async {
            calls++;
          },
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Cancel Booking'));
    await tester.tap(find.text('Cancel Booking'));
    await tester.pumpAndSettle();
    clock = start;
    await tester.pump(const Duration(minutes: 1));
    await tester.tap(find.text('Yes, Cancel'));
    await tester.pumpAndSettle();
    expect(calls, 0);
    expect(find.textContaining('has started'), findsOneWidget);
  });
}
