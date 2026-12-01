import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/api_client.dart';
import '../core/biometric_service.dart';

final apiClientProvider = Provider<ApiClient>((ref) => ApiClient());
final biometricProvider = Provider<BiometricService>((ref) => BiometricService());

final themeModeProvider = StateProvider<ThemeMode>((ref) => ThemeMode.dark);

class AuthState {
  final bool loading;
  final Map<String, dynamic>? user;
  final bool mfaRequired;
  final String? error;

  const AuthState({this.loading = false, this.user, this.mfaRequired = false, this.error});
}

class AuthNotifier extends StateNotifier<AuthState> {
  final ApiClient client;
  final BiometricService biometrics;

  AuthNotifier(this.client, this.biometrics) : super(const AuthState());

  Future<void> login(String email, String password, {String? mfaCode}) async {
    state = const AuthState(loading: true);
    try {
      final res = await client.dio.post('/auth/login', data: {
        'email': email,
        'password': password,
        if (mfaCode != null && mfaCode.isNotEmpty) 'mfaCode': mfaCode,
      });

      if (res.data['mfaRequired'] == true || res.data['data']?['mfaRequired'] == true) {
        state = const AuthState(mfaRequired: true);
        return;
      }

      final data = res.data['data'];
      await client.storage.write(key: 'access_token', value: data['accessToken']);
      await client.storage.write(key: 'refresh_token', value: data['refreshToken']);
      state = AuthState(user: Map<String, dynamic>.from(data['user']));
    } catch (e) {
      state = AuthState(error: e.toString());
    }
  }

  Future<bool> unlockWithBiometrics() async {
    final token = await client.storage.read(key: 'access_token');
    if (token == null) return false;
    final ok = await biometrics.authenticate();
    if (!ok) return false;
    try {
      final res = await client.dio.get('/auth/profile');
      state = AuthState(user: Map<String, dynamic>.from(res.data['data']));
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<void> logout() async {
    await client.storage.deleteAll();
    state = const AuthState();
  }
}

final authProvider = StateNotifierProvider<AuthNotifier, AuthState>((ref) {
  return AuthNotifier(ref.read(apiClientProvider), ref.read(biometricProvider));
});
