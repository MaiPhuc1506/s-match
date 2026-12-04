import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/network/api_client.dart';
import 'package:mobile/features/auth/services/auth_service.dart';
import 'package:mobile/features/match/screens/live_open_match_screen.dart';
import 'package:mobile/features/match/screens/match_notifications_screen.dart';

void main() {
  final oldUser = AuthService.instance.currentUser;
  late InterceptorsWrapper interceptor;

  setUp(() {
    AuthService.instance.currentUser = {
      'id': 30,
      'role': {'name': 'PLAYER'},
    };
  });

  tearDown(() {
    AuthService.instance.currentUser = oldUser;
    ApiClient.instance.dio.interceptors.remove(interceptor);
  });

  testWidgets('TC #1, #5, #8: Loads notifications, marks read and navigates to matchId; shows error SnackBar on offline failure', (tester) async {
    bool failMarkRead = false;
    int readCalls = 0;

    interceptor = InterceptorsWrapper(
      onRequest: (options, handler) {
        if (options.method == 'GET' && options.path == '/matches/notifications') {
          return handler.resolve(
            Response(
              requestOptions: options,
              statusCode: 200,
              data: [
                {'id': 102, 'matchId': 77, 'kind': 'REQUEST_APPROVED', 'isRead': false},
              ],
            ),
          );
        }
        if (options.method == 'PATCH' && options.path == '/matches/notifications/102/read') {
          if (failMarkRead) {
            return handler.reject(
              DioException(requestOptions: options, type: DioExceptionType.connectionError),
            );
          }
          readCalls += 1;
          return handler.resolve(
            Response(requestOptions: options, statusCode: 200, data: {'id': 102, 'isRead': true}),
          );
        }
        if (options.method == 'GET' && options.path == '/matches/77') {
          return handler.resolve(
            Response(
              requestOptions: options,
              statusCode: 200,
              data: {
                'id': 77,
                'title': 'Live Match 77',
                'hostId': 3,
                'status': 'OPEN',
                'startTime': DateTime.now().add(const Duration(hours: 2)).toUtc().toIso8601String(),
                'endTime': DateTime.now().add(const Duration(hours: 3)).toUtc().toIso8601String(),
                'participantCount': 2,
                'maxPlayers': 4,
                'minSkillLevel': 1,
                'maxSkillLevel': 5,
                'participants': [],
              },
            ),
          );
        }
        return handler.next(options);
      },
    );
    ApiClient.instance.dio.interceptors.add(interceptor);

    await tester.pumpWidget(const MaterialApp(home: MatchNotificationsScreen()));
    await tester.pumpAndSettle();

    expect(find.text('Your join request was approved'), findsOneWidget);

    // Offline failure first -> shows SnackBar 'Unable to open notification. Try again.'
    failMarkRead = true;
    await tester.tap(find.text('Your join request was approved'));
    await tester.pumpAndSettle();
    expect(find.text('Unable to open notification. Try again.'), findsOneWidget);
    expect(find.byType(LiveOpenMatchScreen), findsNothing);

    // Online retry -> marks read and navigates to LiveOpenMatchScreen(matchId: 77)
    failMarkRead = false;
    await tester.tap(find.text('Your join request was approved'));
    await tester.pumpAndSettle();
    expect(readCalls, 1);
    expect(find.byType(LiveOpenMatchScreen), findsOneWidget);
  });
}
