import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../providers/auth_provider.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _emailCtrl = TextEditingController();
  final _passCtrl = TextEditingController();
  final _mfaCtrl = TextEditingController();

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(authProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('SwordNex EduOS'),
        actions: [
          IconButton(
            icon: const Icon(Icons.brightness_6),
            onPressed: () {
              final cur = ref.read(themeModeProvider);
              ref.read(themeModeProvider.notifier).state =
                  cur == ThemeMode.dark ? ThemeMode.light : ThemeMode.dark;
            },
          ),
        ],
      ),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Icon(Icons.school, size: 56, color: Color(0xFF10B981)),
              const SizedBox(height: 16),
              const Text(
                'Sign In to Your Campus Portal',
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 24),
              TextField(
                controller: _emailCtrl,
                decoration: const InputDecoration(labelText: 'Official Email', border: OutlineInputBorder()),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _passCtrl,
                obscureText: true,
                decoration: const InputDecoration(labelText: 'Password', border: OutlineInputBorder()),
              ),
              if (auth.mfaRequired) ...[
                const SizedBox(height: 12),
                TextField(
                  controller: _mfaCtrl,
                  decoration: const InputDecoration(labelText: '6-Digit MFA Code', border: OutlineInputBorder()),
                ),
              ],
              if (auth.error != null) ...[
                const SizedBox(height: 12),
                Text(auth.error!, style: const TextStyle(color: Colors.redAccent, fontSize: 12)),
              ],
              const SizedBox(height: 18),
              ElevatedButton(
                onPressed: auth.loading
                    ? null
                    : () => ref.read(authProvider.notifier).login(
                          _emailCtrl.text.trim(),
                          _passCtrl.text,
                          mfaCode: _mfaCtrl.text.trim(),
                        ),
                child: auth.loading ? const CircularProgressIndicator() : const Text('Sign In'),
              ),
              const SizedBox(height: 10),
              OutlinedButton.icon(
                icon: const Icon(Icons.fingerprint),
                label: const Text('Biometric Unlock'),
                onPressed: () => ref.read(authProvider.notifier).unlockWithBiometrics(),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
