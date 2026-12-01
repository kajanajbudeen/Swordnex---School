import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:swordnex_eduos_mobile/main.dart';

void main() {
  testWidgets('SwordNex EduOS login screen renders cleanly', (WidgetTester tester) async {
    await tester.pumpWidget(const ProviderScope(child: SwordNexEduOsApp()));
    expect(find.text('SwordNex EduOS'), findsOneWidget);
    expect(find.text('Sign In'), findsOneWidget);
  });
}
