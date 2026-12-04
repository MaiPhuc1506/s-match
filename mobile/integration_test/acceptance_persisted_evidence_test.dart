import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:integration_test/integration_test.dart';
import 'package:mobile/core/network/api_client.dart';
import 'package:mobile/features/auth/screens/skill_assessment_screen.dart';
import 'package:mobile/features/auth/services/auth_service.dart';
import 'package:mobile/features/feedback/screens/rating_history_screen.dart';
import 'package:mobile/features/match/screens/live_open_match_screen.dart';

/// Reads existing synthetic acceptance records on the isolated local harness.
/// Does not submit feedback, change skills/consent, or persist an app session.
void main() {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  const base = String.fromEnvironment('API_BASE_URL');
  const emails = [
    String.fromEnvironment('QA_EMAIL_0'),
    String.fromEnvironment('QA_EMAIL_1'),
  ];
  const passwords = [
    String.fromEnvironment('QA_PASSWORD_0'),
    String.fromEnvironment('QA_PASSWORD_1'),
  ];
  const ids = [
    int.fromEnvironment('QA_USER_0'),
    int.fromEnvironment('QA_USER_1'),
  ];
  const invitationId = int.fromEnvironment('QA_INVITATION_MATCH');

  testWidgets(
    'persisted progression, reciprocal histories and invitation roster',
    (tester) async {
      expect(Uri.parse(base).host, 'localhost');
      expect(Uri.parse(base).port, 3103);
      GoogleFonts.config.allowRuntimeFetching = false;
      final http = Dio(BaseOptions(baseUrl: base));
      var screen = 0;

      Future<void> signIn(int index) async {
        final response = await http.post<Map<String, dynamic>>(
          '/auth/login',
          data: {'email': emails[index], 'password': passwords[index]},
        );
        final data = response.data!;
        expect((data['user'] as Map)['id'], ids[index]);
        ApiClient.instance.setToken(
          data['accessToken'] as String,
          refreshToken: data['refreshToken'] as String,
        );
        AuthService.instance.currentUser = Map<String, dynamic>.from(
          data['user'] as Map,
        );
      }

      Future<void> mount(Widget child) async {
        await tester.pumpWidget(
          ProviderScope(
            key: ValueKey(screen++),
            child: MaterialApp(home: child),
          ),
        );
        await tester.pumpAndSettle(const Duration(seconds: 3));
      }

      Future<void> capture(String name) async {
        final result = await binding.takeScreenshot(name);
        final saved = await http.post<Map<String, dynamic>>(
          '/__test/evidence',
          data: Stream.value(result),
          options: Options(
            headers: {
              'content-type': 'application/octet-stream',
              'x-test-evidence-name': name,
            },
          ),
        );
        expect(saved.data?['saved'], isTrue);
        debugPrint('Acceptance screenshot retained by isolated harness: $name');
      }

      Future<void> showReciprocal() async {
        final review = find.text('Isolated QA reciprocal feedback');
        await tester.scrollUntilVisible(
          review,
          180,
          scrollable: find.byType(Scrollable).first,
          maxScrolls: 25,
        );
        await tester.pumpAndSettle();
        expect(review, findsOneWidget);
      }

      try {
        await signIn(0);
        await mount(const SkillAssessmentScreen());
        expect(find.textContaining('3.1/5'), findsWidgets);
        expect(find.text('Skill Breakdown'), findsOneWidget);
        await capture('continuation-isolated-progression-radar');
        await tester.tap(find.text('Details'));
        await tester.pumpAndSettle();
        await capture('continuation-isolated-progression-details');

        for (var index = 0; index < 2; index++) {
          await signIn(index);
          await mount(const RatingHistoryScreen());
          await showReciprocal();
          await capture('continuation-isolated-user-$index-received');
          await tester.scrollUntilVisible(
            find.text('Given'),
            -180,
            scrollable: find.byType(Scrollable).first,
            maxScrolls: 25,
          );
          await tester.tap(find.text('Given'));
          await tester.pumpAndSettle();
          await showReciprocal();
          await capture('continuation-isolated-user-$index-given');
        }

        await signIn(0);
        await mount(const LiveOpenMatchScreen(matchId: invitationId));
        expect(find.text('Your status: ACCEPTED'), findsOneWidget);
        expect(find.text('2 / 2 players'), findsOneWidget);
        await capture('continuation-isolated-invitee-accepted');
        await signIn(1);
        await mount(const LiveOpenMatchScreen(matchId: invitationId));
        expect(find.text('2 / 2 players'), findsOneWidget);
        await capture('continuation-isolated-host-full');
        expect(tester.takeException(), isNull);
      } finally {
        await tester.pumpWidget(const SizedBox.shrink());
        ApiClient.instance.clearToken();
        AuthService.instance.currentUser = null;
        http.close();
      }
    },
  );
}
