import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:mobile/core/network/api_client.dart';
import 'package:mobile/features/auth/services/auth_service.dart';
import 'package:mobile/features/dashboard/data/dashboard_repository.dart';
import 'package:mobile/features/dashboard/screens/dashboard_screen.dart';
import 'package:mobile/features/dashboard/widgets/dashboard_widgets.dart';

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  testWidgets('An unauthenticated dashboard cannot enter facility management', (
    tester,
  ) async {
    ApiClient.instance.clearToken();
    AuthService.instance.currentUser = null;
    await tester.pumpWidget(
      const ProviderScope(
        child: MaterialApp(home: DashboardScreen(role: DashboardRole.owner)),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('dashboard-tab-4')));
    await tester.pumpAndSettle();
    expect(find.text('Sign In Required'), findsOneWidget);
    expect(find.text('Manage Facilities'), findsNothing);
    expect(ApiClient.instance.token, isNull);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Player account cannot open owner facility management', (
    tester,
  ) async {
    final client = ApiClient.instance;
    final oldToken = client.token;
    final oldUser = AuthService.instance.currentUser;
    client.setToken('player-token');
    AuthService.instance.currentUser = {'role': 'PLAYER'};
    addTearDown(() {
      if (oldToken == null) {
        client.clearToken();
      } else {
        client.setToken(oldToken);
      }
      AuthService.instance.currentUser = oldUser;
    });
    final repo = _FakeLiveDashboardRepository(onLoad: (_, _, _) {});
    await tester.pumpWidget(
      ProviderScope(
        overrides: [dashboardRepositoryProvider.overrideWithValue(repo)],
        child: const MaterialApp(
          home: DashboardScreen(role: DashboardRole.owner),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('dashboard-tab-1')));
    await tester.pumpAndSettle();
    expect(find.text('Sign In Required'), findsOneWidget);
    expect(find.text('My Facilities'), findsNothing);
  });

  testWidgets(
    'Owner Courts opens owned facilities and a read-only live schedule',
    (tester) async {
      tester.view.physicalSize = const Size(393, 852);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final client = ApiClient.instance;
      final oldToken = client.token;
      final oldUser = AuthService.instance.currentUser;
      client.setToken('owner-token');
      AuthService.instance.currentUser = {'role': 'COURT_OWNER'};
      final calls = <String>[];
      final patches = <Object?>[];
      final hours = [
        for (var d = 0; d < 7; d++)
          {'dayOfWeek': d, 'openTime': '05:00', 'closeTime': '23:00'},
      ];
      final court = {
        'id': 51,
        'name': 'Court 1',
        'status': 'ACTIVE',
        'courtType': 'INDOOR',
        'timeSlots': [
          for (var day = 0; day < 7; day++)
            for (var hour = 5; hour < 23; hour++)
              {
                'id': day * 100 + hour,
                'dayOfWeek': day,
                'startTime': '${hour.toString().padLeft(2, '0')}:00',
                'endTime': '${(hour + 1).toString().padLeft(2, '0')}:00',
                'price': 80000,
                'isActive': true,
              },
        ],
      };
      final facility = {
        'id': 45,
        'name': 'Owned Centre',
        'address': 'Da Nang',
        'courts': [court],
        'operatingHours': hours,
      };
      final interceptor = InterceptorsWrapper(
        onRequest: (options, handler) {
          calls.add('${options.method} ${options.path}');
          Object data;
          if (options.path == '/facilities/my') {
            data = [facility];
          } else if (options.path == '/facilities/45') {
            data = facility;
          } else if (options.path.endsWith('/availability')) {
            expect(
              options.queryParameters['date'],
              matches(r'^\d{4}-\d{2}-\d{2}$'),
            );
            data = [
              {
                'id': 1,
                'startTime': '05:00',
                'endTime': '06:00',
                'isBooked': false,
                'isActive': true,
                'status': 'AVAILABLE',
              },
              {
                'id': 2,
                'startTime': '06:00',
                'endTime': '07:00',
                'isBooked': true,
                'isActive': true,
                'status': 'BOOKED',
              },
              {
                'id': 3,
                'startTime': '23:00',
                'endTime': '24:00',
                'isBooked': false,
                'isActive': false,
                'status': 'LOCKED',
              },
            ];
          } else if (options.method == 'PATCH') {
            patches.add(options.data);
            data = <String, dynamic>{};
          } else {
            fail('Unexpected request ${options.method} ${options.path}');
          }
          handler.resolve(
            Response(requestOptions: options, data: data, statusCode: 200),
          );
        },
      );
      client.dio.interceptors.add(interceptor);
      addTearDown(() {
        client.dio.interceptors.remove(interceptor);
        if (oldToken == null) {
          client.clearToken();
        } else {
          client.setToken(oldToken);
        }
        AuthService.instance.currentUser = oldUser;
      });
      final repo = _FakeLiveDashboardRepository(onLoad: (_, _, _) {});
      await tester.pumpWidget(
        ProviderScope(
          overrides: [dashboardRepositoryProvider.overrideWithValue(repo)],
          child: const MaterialApp(
            home: DashboardScreen(role: DashboardRole.owner),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const ValueKey('dashboard-tab-1')));
      await tester.pumpAndSettle();
      expect(find.text('My Facilities'), findsOneWidget);
      expect(find.text('Owned Centre'), findsOneWidget);
      expect(calls, contains('GET /facilities/my'));
      await tester.tap(find.text('Owned Centre'));
      await tester.pumpAndSettle();
      expect(
        calls,
        contains('GET /facilities/45/courts/51/time-slots/availability'),
      );
      expect(
        find.byKey(const ValueKey('owner-slot-51-06:00 – 06:30')),
        findsOneWidget,
      );
      expect(find.text('Continue'), findsNothing);
      expect(find.byType(Switch), findsNothing);

      final manage = find.byKey(const ValueKey('manage-court-51'));
      await tester.scrollUntilVisible(
        manage,
        200,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.tap(manage);
      await tester.pumpAndSettle();
      expect(find.byType(Switch), findsNWidgets(18));
      final edit = find.byTooltip('Edit slot price').first;
      await tester.ensureVisible(edit);
      await tester.tap(edit);
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField).last, '123000');
      await tester.tap(find.text('Lưu'));
      await tester.pumpAndSettle();
      expect(patches, [
        {'price': 123000.0},
      ]);
      expect(
        calls.any(
          (call) =>
              RegExp(r'^PATCH /facilities/45/courts/51/time-slots/\d+/pricing$')
                  .hasMatch(call),
        ),
        isTrue,
      );
      expect(calls.where((call) => call.startsWith('POST /bookings')), isEmpty);
      expect(find.text('Edit slot price'), findsNothing);
      await tester.tap(find.byIcon(Icons.arrow_back_ios_new));
      await tester.pumpAndSettle();
      expect(find.text('My Facilities'), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('dashboard-tab-2')));
      await tester.pumpAndSettle();
      expect(find.text('No bookings'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('Owner booking details do not invent date, duration or phone', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: OwnerBookingDetailScreen(
          booking: DashboardBooking(
            'Court 1',
            'Actual player',
            '18:00–18:30',
            'Confirmed',
            '45000 VND',
            startTime: DateTime.parse('2026-11-09T11:00:00Z'),
            endTime: DateTime.parse('2026-11-09T11:30:00Z'),
            facilityName: 'Owned Centre',
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('09/11/2026 · UTC+7'), findsOneWidget);
    expect(find.text('18:00–18:30 · 30 min'), findsOneWidget);
    expect(find.text('Actual player'), findsOneWidget);
    expect(find.text('Owned Centre'), findsOneWidget);
    expect(find.textContaining('901234567'), findsNothing);
    expect(find.text('Contact Player'), findsNothing);
  });

  testWidgets(
    'Demo figures are opened explicitly without API calls and Back restores live dashboard',
    (tester) async {
      tester.view.physicalSize = const Size(393, 852);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final dio = Dio();
      var requests = 0;
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (o, h) {
            requests++;
            h.reject(DioException(requestOptions: o));
          },
        ),
      );
      final repository = DashboardRepository(
        dio: dio,
        token: () => null,
        role: () => 'COURT_OWNER',
      );
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            dashboardRepositoryProvider.overrideWithValue(repository),
          ],
          child: const MaterialApp(
            home: DashboardScreen(role: DashboardRole.owner),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('24,850,000đ'), findsNothing);
      await tester.tap(find.byTooltip('View demo data'));
      await tester.pumpAndSettle();
      expect(find.text('Demo data · No real payments'), findsOneWidget);
      expect(find.text('4 / 6 courts'), findsOneWidget);
      expect(find.text('Bookings today'), findsOneWidget);
      expect(find.text('18:00'), findsOneWidget);
      await tester.drag(
        find.byType(SingleChildScrollView).first,
        const Offset(0, -900),
      );
      await tester.pump(const Duration(milliseconds: 300));
      await tester.pumpAndSettle();
      expect(find.text('24,850,000đ'), findsOneWidget);
      expect(find.text('326'), findsOneWidget);
      expect(find.text('76%'), findsOneWidget);
      expect(requests, 0);
      await tester.tap(find.byTooltip('Back'));
      await tester.pumpAndSettle();
      expect(find.text('Demo data · No real payments'), findsNothing);
      expect(find.text('24,850,000đ'), findsNothing);
      expect(find.byTooltip('View demo data'), findsOneWidget);
      expect(requests, 0);
      expect(tester.takeException(), isNull);
    },
  );

  Future<void> pump(
    WidgetTester tester, {
    DashboardRole role = DashboardRole.owner,
    int tab = 0,
    Size size = const Size(393, 852),
    double scale = 1,
  }) async {
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          builder: (_, child) => MediaQuery(
            data: MediaQueryData(
              size: size,
              padding: const EdgeInsets.only(top: 59, bottom: 34),
              textScaler: TextScaler.linear(scale),
              disableAnimations: true,
            ),
            child: child!,
          ),
          home: DashboardScreen(
            key: UniqueKey(),
            role: role,
            initialTab: tab,
            preview: true,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets(
    'Owner daily demo opens correct booking and View all, and resets date',
    (tester) async {
      await pump(tester);
      expect(find.text('Your courts today'), findsOneWidget);
      expect(find.text('4 / 6 courts'), findsOneWidget);
      expect(find.text('1 in use · 1 under maintenance'), findsOneWidget);
      expect(find.text('12'), findsOneWidget);
      expect(find.text('3 upcoming'), findsOneWidget);
      await tester.tap(find.text('18:00'));
      await tester.pumpAndSettle();
      expect(find.text('Booking Details'), findsOneWidget);
      expect(find.text('Court 01'), findsOneWidget);
      await tester.tap(find.byTooltip('Back'));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('View all'));
      await tester.tap(find.text('View all'));
      await tester.pumpAndSettle();
      expect(find.text('Court 02'), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('dashboard-tab-0')));
      await tester.pumpAndSettle();
      // Choose a different day through the existing native date picker.
      await tester.tap(find.byType(DashboardSelector).last);
      await tester.pumpAndSettle();
      final date = DateTime.now();
      final differentDay = date.day == 1 ? 2 : 1;
      await tester.tap(find.text('$differentDay').last);
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
      expect(find.text('4 / 6 courts'), findsNothing);
      expect(
        find.text('No demo snapshot for the selected date.'),
        findsOneWidget,
      );
      await tester.tap(find.text('Today'));
      await tester.pumpAndSettle();
      expect(find.text('4 / 6 courts'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'Owner tabs preserve bottom navigation position and booking filters work',
    (tester) async {
      await pump(tester);
      final position = tester.getTopLeft(
        find.byKey(const ValueKey('dashboard-tab-0')),
      );
      await tester.tap(find.byKey(const ValueKey('dashboard-tab-2')));
      await tester.pumpAndSettle();
      expect(
        tester.getTopLeft(find.byKey(const ValueKey('dashboard-tab-0'))),
        position,
      );
      expect(find.text('Court 01'), findsOneWidget);
      await tester.tap(find.text('Pending').first);
      await tester.pumpAndSettle();
      expect(find.text('Court 01'), findsNothing);
      expect(find.text('Court 02'), findsOneWidget);
      await tester.tap(find.text('Cancelled'));
      await tester.pumpAndSettle();
      expect(find.text('No bookings'), findsOneWidget);
      await tester.tap(find.text('All'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField), 'Tran Thi B');
      await tester.pumpAndSettle();
      expect(find.text('Court 01'), findsNothing);
      await tester.tap(find.text('Court 02'));
      await tester.pumpAndSettle();
      expect(find.text('Booking Details'), findsOneWidget);
      await tester.tap(find.byTooltip('Back'));
      await tester.pumpAndSettle();
      expect(find.text('Court 02'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('Admin role tabs search, filter, and chart period sheet', (
    tester,
  ) async {
    await pump(tester, role: DashboardRole.admin, tab: 1);
    await tester.enterText(find.byType(TextField), 'Tran');
    await tester.pumpAndSettle();
    expect(find.text('Tran Thi B'), findsOneWidget);
    expect(find.text('Nguyen Van A'), findsNothing);
    await tester.enterText(find.byType(TextField), '');
    await tester.tap(find.text('Owners (42)'));
    await tester.pumpAndSettle();
    expect(find.text('Sky Court Owner'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('dashboard-tab-2')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Pending (28)'));
    await tester.pumpAndSettle();
    expect(find.text('Star Badminton Club'), findsOneWidget);
    expect(find.text('Sky Badminton Center'), findsNothing);
    await tester.tap(find.byKey(const ValueKey('dashboard-tab-3')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('6 Months').first);
    await tester.pumpAndSettle();
    await tester.tap(find.text('This Year'));
    await tester.pumpAndSettle();
    expect(find.text('This Year'), findsNWidgets(2));
    expect(tester.takeException(), isNull);
  });

  for (final size in [
    const Size(393, 852),
    const Size(320, 568),
    const Size(430, 932),
  ]) {
    testWidgets('All nine dashboard screens fit $size', (tester) async {
      for (final role in DashboardRole.values) {
        for (var tab = 0; tab < 4; tab++) {
          await pump(tester, role: role, tab: tab, size: size);
          expect(tester.takeException(), isNull, reason: '$role tab $tab');
          await tester.drag(
            find.byType(SingleChildScrollView).first,
            const Offset(0, -400),
          );
          await tester.pumpAndSettle();
          expect(
            tester.takeException(),
            isNull,
            reason: '$role tab $tab scrolled',
          );
        }
      }
      await tester.pumpWidget(
        const MaterialApp(
          home: OwnerBookingDetailScreen(
            booking: DashboardBooking(
              'Court 01',
              'Nguyen Van A',
              '18:00–19:00',
              'Confirmed',
              '120,000đ',
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    });
  }
  testWidgets('Larger text remains scrollable with reduced motion', (
    tester,
  ) async {
    for (final role in DashboardRole.values) {
      for (var tab = 0; tab < 4; tab++) {
        await pump(
          tester,
          role: role,
          tab: tab,
          size: const Size(393, 852),
          scale: 1.3,
        );
        expect(tester.takeException(), isNull, reason: '$role tab $tab');
      }
    }
  });

  test('Owner loads a dated scoped booking feed and maps persisted records without samples', () async {
    final dio = Dio();
    final calls = <String>[];
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (o, h) {
          calls.add(o.path);
          Object body = <String, dynamic>{};
          if (o.path == '/facilities/my') body = <dynamic>[];
          if (o.path == '/bookings/owner') {
            expect(o.queryParameters, {
              'facilityId': 45,
              'startDate': '2026-11-08T17:00:00.000Z',
              'endDate': '2026-11-09T17:00:00.000Z',
            });
            body = [
              {
                'id': 90,
                'status': 'CONFIRMED',
                'totalPrice': 125000,
                'startTime': '2026-11-09T11:00:00Z',
                'endTime': '2026-11-09T12:00:00Z',
                'user': {'fullName': 'Actual player'},
                'court': {'name': 'Actual court'},
              },
            ];
          }
          h.resolve(Response(requestOptions: o, data: body));
        },
      ),
    );
    final data =
        await DashboardRepository(
          dio: dio,
          token: () => 'owner',
          role: () => 'COURT_OWNER',
        ).load(
          DashboardRole.owner,
          facilityId: 45,
          bookingDate: DateTime(2026, 11, 9),
        );
    expect(calls, contains('/bookings/owner'));
    expect(calls, isNot(contains('/bookings/my')));
    expect(data.bookings.single.court, 'Actual court');
    expect(data.bookings.single.player, 'Actual player');
    expect(data.bookings.single.time, '18:00–19:00');
    expect(data.bookings.single.total, '125.000 VND');
    expect(data.bookings.single.status, 'Confirmed');
    expect(data.preview, isFalse);
  });

  test('Role guard rejects Player before sending a request', () async {
    final dio = Dio();
    var calls = 0;
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (o, h) {
          calls++;
          h.resolve(Response(requestOptions: o, data: []));
        },
      ),
    );
    final repository = DashboardRepository(
      dio: dio,
      token: () => 'player-token',
      role: () => 'PLAYER',
    );
    await expectLater(
      repository.load(DashboardRole.admin),
      throwsA(isA<DashboardSessionException>()),
    );
    expect(calls, 0);
  });
  test('Live Admin uses existing users/facilities and analytics APIs and never invents statuses', () async {
    final dio = Dio();
    final paths = <String>[];
    final queries = <String, Map<String, dynamic>>{};
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (o, h) {
          paths.add(o.path);
          queries[o.path] = Map.from(o.queryParameters);
          final Object data = switch (o.path) {
            '/users' => [
              {
                'id': 1,
                'fullName': 'Live Player',
                'role': {'name': 'PLAYER'},
              },
            ],
            '/facilities/admin/all' => [
              {
                'id': 9,
                'name': 'Live Facility',
                'courts': [
                  {'id': 1},
                ],
              },
            ],
            '/analytics/admin/overview' => {
              'scope': 'ADMIN',
              'dataStatus': 'READY',
              'summary': {
                'totalActiveUsers': null,
                'totalFacilities': 1,
                'totalBookings': 11,
                'bookingStatusBreakdown': {
                  'pending': 1,
                  'confirmed': 2,
                  'cancelled': 0,
                  'completed': 1,
                },
                'reservedOccupancyRatePercent': 18.5,
                'grossBookedRevenue': 910000,
              },
            },
            '/analytics/revenue/overview' => {
              'range': {'from': '2026-10-01', 'to': '2026-11-01', 'days': 32},
              'revenue': 480000,
              'grossBookedRevenue': 480000,
              'collectedRevenue': null,
              'totalBookings': 4,
              'confirmedBookings': 3,
              'byStatus': {
                'PENDING': 1,
                'CONFIRMED': 2,
                'CANCELLED': 0,
                'COMPLETED': 1,
              },
              'occupancyRate': 0.185,
            },
            '/analytics/revenue/trend' => {
              'granularity': 'month',
              'totalRevenue': 480000,
              'totalBookings': 4,
              'series': [
                {
                  'period': '2026-10',
                  'revenue': 300000,
                  'bookingCount': 2,
                  'bookedHours': 4,
                },
                {
                  'period': '2026-11',
                  'revenue': 180000,
                  'bookingCount': 2,
                  'bookedHours': 3,
                },
              ],
            },
            '/analytics/revenue/court-utilization' => {
              'courts': [
                {
                  'courtId': 1,
                  'courtName': 'Court 1',
                  'facilityId': 9,
                  'facilityName': 'Live Facility',
                  'status': 'ACTIVE',
                  'bookingCount': 3,
                  'revenue': 480000,
                  'bookedHours': 7,
                  'availableHours': 84,
                  'utilizationRate': 0.0833,
                },
              ],
            },
            _ => const <Object>[],
          };
          h.resolve(Response(requestOptions: o, data: data));
        },
      ),
    );
    final data = await DashboardRepository(
      dio: dio,
      token: () => 'admin-token',
      role: () => 'ADMIN',
    ).load(DashboardRole.admin, period: '6 Months', facilityId: 9);
    expect(
      paths,
      unorderedEquals([
        '/users',
        '/facilities/admin/all',
        '/analytics/admin/overview',
        '/analytics/revenue/overview',
        '/analytics/revenue/trend',
        '/analytics/revenue/court-utilization',
      ]),
    );
    expect(data.preview, isFalse);
    expect(data.playerCount, 1);
    expect(data.people.single.status, isNull);
    expect(data.facilities.single.status, isNull);
    expect(data.analytics, isNotNull);
    expect(data.analytics!.grossBookedRevenue, 480000);
    expect(data.analytics!.collectedRevenue, isNull);
    expect(data.analytics!.totalBookings, 11);
    final range = DashboardDateRange.forPeriod('6 Months');
    expect(
      queries['/analytics/admin/overview']!['startDate'],
      range.startDateIso,
    );
    expect(queries['/analytics/admin/overview']!['endDate'], range.endDateIso);
    expect(queries['/analytics/revenue/overview']!['from'], range.from);
    expect(queries['/analytics/revenue/overview']!['to'], range.to);
    expect(
      queries['/analytics/revenue/trend']!['granularity'],
      range.granularity,
    );
    expect(data.analytics!.occupancyRatePercent, 18.5);
    expect(data.analytics!.trendSeries, hasLength(2));
    expect(data.analytics!.courts.single.courtName, 'Court 1');
  });

  test(
    'Admin moderation actions call ban/unban and approve/reject endpoints',
    () async {
      final dio = Dio();
      final requests = <(String, String, Object?)>[];
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (o, h) {
            requests.add((o.method, o.path, o.data));
            h.resolve(Response(requestOptions: o, data: {'ok': true}));
          },
        ),
      );
      final repo = DashboardRepository(
        dio: dio,
        token: () => 'admin-token',
        role: () => 'ADMIN',
      );
      await repo.banUser(5, reason: 'No-show');
      await repo.unbanUser(5);
      await repo.approveFacility(12);
      await repo.rejectFacility(12, reason: 'Incomplete address');

      expect(requests.map((r) => '${r.$1} ${r.$2}').toList(), [
        'PATCH /users/5/ban',
        'PATCH /users/5/unban',
        'PATCH /facilities/12/approve',
        'PATCH /facilities/12/reject',
      ]);
      expect(requests[0].$3, {'reason': 'No-show'});
      expect(requests[3].$3, {'reason': 'Incomplete address'});
    },
  );
  testWidgets(
    'Live Owner dashboard renders real analytics metrics and updates facility/period filters without fixtures',
    (tester) async {
      final requestedFacilities = <Object?>[];
      final requestedPeriods = <String?>[];
      final repo = _FakeLiveDashboardRepository(
        onLoad: (role, period, facilityId) {
          requestedPeriods.add(period);
          requestedFacilities.add(facilityId);
        },
        bookings: [
          DashboardBooking(
            'Court 1',
            'Player A',
            '08:00–09:00',
            'Confirmed',
            '170,000đ',
            totalValue: 170000,
            startTime: DateTime(2020, 1, 1),
            endTime: DateTime(2020, 1, 1, 1),
          ),
          DashboardBooking(
            'Court 2',
            'Player B',
            '09:00–10:00',
            'Completed',
            '85,000đ',
            totalValue: 85000,
            startTime: DateTime(2020, 1, 1),
            endTime: DateTime(2020, 1, 1, 1),
          ),
          DashboardBooking(
            'Court 3',
            'Player C',
            '10:00–11:00',
            'Cancelled',
            '85,000đ',
            totalValue: 85000,
            startTime: DateTime(2020, 1, 1),
            endTime: DateTime(2020, 1, 1, 1),
          ),
        ],
      );
      await tester.pumpWidget(
        ProviderScope(
          overrides: [dashboardRepositoryProvider.overrideWithValue(repo)],
          child: const MaterialApp(
            home: DashboardScreen(role: DashboardRole.owner, preview: false),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Available now'), findsOneWidget);
      expect(find.text('4 / 6 courts'), findsNothing);
      expect(find.text('12'), findsNothing);
      await tester.scrollUntilVisible(
        find.text("Today's booked value"),
        150,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();
      expect(find.text("Today's booked value"), findsOneWidget);
      expect(find.text('255,000đ'), findsOneWidget);
      await tester.scrollUntilVisible(
        find.text('Gross Booked Value'),
        150,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pump(const Duration(milliseconds: 300));
      await tester.pumpAndSettle();
      expect(find.text('Gross Booked Value'), findsOneWidget);
      expect(find.text('640,000đ'), findsOneWidget);
      expect(find.text('14.2%'), findsOneWidget);
      expect(find.text('24,850,000đ'), findsNothing);

      await tester.drag(
        find.byType(SingleChildScrollView).first,
        const Offset(0, 1200),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('All facilities'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Star Badminton Club'));
      await tester.pumpAndSettle();
      expect(requestedFacilities.last, 2);
    },
  );
  test(
    'API failure is propagated instead of replaced with design fixtures',
    () async {
      final dio = Dio();
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (o, h) => h.reject(
            DioException(
              requestOptions: o,
              response: Response(requestOptions: o, statusCode: 403),
            ),
          ),
        ),
      );
      await expectLater(
        DashboardRepository(
          dio: dio,
          token: () => 'owner-token',
          role: () => 'COURT_OWNER',
        ).load(DashboardRole.owner),
        throwsA(isA<DioException>()),
      );
    },
  );
  test(
    'In-flight response cannot be applied after an account switch',
    () async {
      final dio = Dio();
      final ready = Completer<RequestOptions>();
      final reply = Completer<void>();
      var token = 'first';
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (o, h) async {
            if (!ready.isCompleted) ready.complete(o);
            await reply.future;
            h.resolve(Response(requestOptions: o, data: []));
          },
        ),
      );
      final pending = DashboardRepository(
        dio: dio,
        token: () => token,
        role: () => 'COURT_OWNER',
      ).load(DashboardRole.owner);
      await ready.future;
      token = 'second';
      final check = expectLater(
        pending,
        throwsA(isA<DashboardSessionException>()),
      );
      reply.complete();
      await check;
    },
  );
}

class _FakeLiveDashboardRepository extends DashboardRepository {
  _FakeLiveDashboardRepository({required this.onLoad, this.bookings = const []})
    : super(token: () => 'owner-token', role: () => 'COURT_OWNER');

  final void Function(DashboardRole role, String? period, int? facilityId)
  onLoad;
  final List<DashboardBooking> bookings;

  @override
  Future<DashboardData> load(
    DashboardRole role, {
    bool preview = false,
    String? period,
    int? facilityId,
    DateTime? now,
    DateTime? bookingDate,
  }) async {
    onLoad(role, period, facilityId);
    return DashboardData(
      preview: false,
      people: const [],
      facilities: const [
        DashboardFacility(1, 'Sky Badminton Center', 4),
        DashboardFacility(2, 'Star Badminton Club', 3),
      ],
      analytics: const DashboardAnalytics(
        dataStatus: 'READY',
        grossBookedRevenue: 640000,
        collectedRevenue: null,
        totalBookings: 8,
        confirmedBookings: 6,
        occupancyRatePercent: 14.2,
        bookedHours: 12,
        availableHours: 84,
        byStatus: {
          'PENDING': 1,
          'CONFIRMED': 5,
          'CANCELLED': 1,
          'COMPLETED': 1,
        },
        trendSeries: [
          DashboardTrendPoint(
            period: '2026-10-28',
            revenue: 320000,
            bookingCount: 4,
            bookedHours: 6,
          ),
          DashboardTrendPoint(
            period: '2026-10-29',
            revenue: 320000,
            bookingCount: 4,
            bookedHours: 6,
          ),
        ],
        courts: [
          DashboardCourtUtilization(
            courtId: 1,
            courtName: 'Court 1',
            facilityId: 1,
            facilityName: 'Sky Badminton Center',
            status: 'ACTIVE',
            bookingCount: 6,
            revenue: 640000,
            bookedHours: 12,
            availableHours: 84,
            utilizationRate: 0.142,
          ),
        ],
      ),
      bookings: bookings,
    );
  }
}
