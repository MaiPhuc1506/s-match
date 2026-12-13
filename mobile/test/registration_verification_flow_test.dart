import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:mobile/core/network/api_client.dart';
import 'package:mobile/features/auth/screens/forgot_password_screen.dart';
import 'package:mobile/features/auth/screens/login_screen.dart';

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);
  testWidgets('pending Owner is told to await Admin approval', (tester) async {
    await tester.pumpWidget(const MaterialApp(
      home: VerifyCodeScreen(
        email: 'owner@example.test',
        registration: true,
        pendingOwnerApproval: true,
      ),
    ));
    expect(find.textContaining('requires Admin approval'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });
  testWidgets(
    'registration OTP returns to Login without requesting a reset token',
    (tester) async {
      final paths = <String>[];
      final interceptor = InterceptorsWrapper(
        onRequest: (o, h) {
          paths.add(o.path);
          h.resolve(
            Response(
              requestOptions: o,
              statusCode: 201,
              data: {'verified': true},
            ),
          );
        },
      );
      ApiClient.instance.dio.interceptors.add(interceptor);
      addTearDown(
        () => ApiClient.instance.dio.interceptors.remove(interceptor),
      );
      await tester.pumpWidget(
        const MaterialApp(
          home: VerifyCodeScreen(email: 'qa@example.test', registration: true),
        ),
      );
      await tester.tap(find.text('Verify'));
      await tester.pump();
      expect(find.text('Enter the 6-digit verification code.'), findsOneWidget);
      for (var i = 0; i < 6; i++) {
        await tester.enterText(find.byKey(ValueKey('otp-$i')), '123456'[i]);
      }
      await tester.tap(find.text('Verify'));
      await tester.pumpAndSettle();
      expect(paths, ['/auth/email-verification/verify']);
      expect(find.byType(LoginScreen), findsOneWidget);
      expect(find.byType(CreateNewPasswordScreen), findsNothing);
      await tester.pumpWidget(const SizedBox());
    },
  );
}
