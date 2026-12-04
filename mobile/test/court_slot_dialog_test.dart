import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/network/api_client.dart';
import 'package:mobile/features/facility/widgets/court_slot_dialog.dart';

void main() {
  testWidgets('validation remains visible when selected weekdays grow', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Center(
            child: Builder(
              builder: (context) => TextButton(
                onPressed: () => showDialog<void>(
                  context: context,
                  builder: (_) => CourtSlotDialog(
                    facilityId: 1,
                    courtId: 1,
                    date: DateTime(2026, 12, 7),
                    hours: const [
                      {
                        'dayOfWeek': 1,
                        'openTime': '06:00',
                        'closeTime': '22:00',
                      },
                    ],
                    onSaved: () async {},
                  ),
                ),
                child: const Text('Open'),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Open'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Tue'));
    await tester.pumpAndSettle();
    final error = find.text(
      'Select weekdays, valid HH:mm times and an hourly price.',
    );
    expect(error, findsOneWidget);
    expect(
      tester
          .getRect(find.byType(AlertDialog))
          .contains(tester.getRect(error).bottomRight),
      isTrue,
    );
  });

  testWidgets('hourly range conversion and partial retry preserve saved days', (
    tester,
  ) async {
    final client = ApiClient.instance;
    client.setToken('test-owner');
    final requests = <Map>[];
    var refreshes = 0;
    var fail = true;
    final interceptor = InterceptorsWrapper(
      onRequest: (options, handler) {
        requests.add(Map.from(options.data));
        final bad = options.data['dayOfWeek'] == 2 && fail;
        if (bad) {
          handler.reject(
            DioException(
              requestOptions: options,
              type: DioExceptionType.badResponse,
              response: Response(
                requestOptions: options,
                statusCode: 400,
                data: {
                  'message': ['Outside operating hours'],
                },
              ),
            ),
          );
        } else {
          handler.resolve(Response(requestOptions: options, statusCode: 201));
        }
      },
    );
    client.dio.interceptors.add(interceptor);
    addTearDown(() {
      client.dio.interceptors.remove(interceptor);
      client.clearToken();
    });
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => TextButton(
            onPressed: () => showDialog<void>(
              context: context,
              builder: (_) => CourtSlotDialog(
                facilityId: 10,
                courtId: 12,
                date: DateTime(2026, 12, 7),
                hours: [
                  {'dayOfWeek': 1, 'openTime': '06:00', 'closeTime': '22:00'},
                ],
                onSaved: () async {
                  refreshes++;
                },
              ),
            ),
            child: const Text('Open'),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Open'));
    await tester.pumpAndSettle();
    expect(
      tester.widget<TextField>(find.byType(TextField).at(0)).controller!.text,
      '06:00',
    );
    await tester.tap(find.text('Tue'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).at(2), '100000');
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(requests.map((r) => r['dayOfWeek']), [1, 2]);
    expect(requests.every((r) => r['price'] == 1600000), isTrue);
    final perMinute = (requests.first['price'] as num) / 960;
    for (final duration in [30, 60, 90]) {
      expect(perMinute * duration, 100000 * duration / 60);
    }
    expect(find.text('Mon: Saved'), findsOneWidget);
    expect(find.text('Tue: Outside operating hours'), findsOneWidget);
    expect(refreshes, 1);
    fail = false;
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(requests.map((r) => r['dayOfWeek']), [1, 2, 2]);
    expect(refreshes, 2);
  });
}
