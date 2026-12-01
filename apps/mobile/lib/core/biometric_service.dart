import 'package:local_auth/local_auth.dart';

class BiometricService {
  final LocalAuthentication _auth = LocalAuthentication();

  Future<bool> authenticate() async {
    final canCheck = await _auth.canCheckBiometrics;
    final supported = await _auth.isDeviceSupported();
    if (!canCheck && !supported) return false;

    return _auth.authenticate(
      localizedReason: 'Unlock SwordNex EduOS securely with Biometrics / Face ID',
      options: const AuthenticationOptions(biometricOnly: true, stickyAuth: true),
    );
  }
}
