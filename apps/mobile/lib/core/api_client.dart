import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class ApiClient {
  static const String baseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://10.0.2.2:4000/api/v1',
  );

  final Dio dio;
  final FlutterSecureStorage storage;

  ApiClient({FlutterSecureStorage? secureStorage})
      : storage = secureStorage ?? const FlutterSecureStorage(),
        dio = Dio(
          BaseOptions(
            baseUrl: baseUrl,
            connectTimeout: const Duration(seconds: 10),
            receiveTimeout: const Duration(seconds: 15),
            headers: {'Content-Type': 'application/json'},
          ),
        ) {
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = await storage.read(key: 'access_token');
          if (token != null) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          return handler.next(options);
        },
        onError: (err, handler) async {
          if (err.response?.statusCode == 401 && !err.requestOptions.path.contains('/auth/login')) {
            final refresh = await storage.read(key: 'refresh_token');
            if (refresh != null) {
              try {
                final r = await dio.post('/auth/refresh', data: {'refreshToken': refresh});
                final newAccess = r.data['data']['accessToken'];
                final newRefresh = r.data['data']['refreshToken'];
                await storage.write(key: 'access_token', value: newAccess);
                await storage.write(key: 'refresh_token', value: newRefresh);
                err.requestOptions.headers['Authorization'] = 'Bearer $newAccess';
                final retry = await dio.fetch(err.requestOptions);
                return handler.resolve(retry);
              } catch (_) {
                await storage.deleteAll();
              }
            }
          }
          return handler.next(err);
        },
      ),
    );
  }
}
