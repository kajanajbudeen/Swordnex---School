import 'dart:convert';
import 'package:path/path.dart';
import 'package:sqflite/sqflite.dart';
import 'api_client.dart';

class OfflineSyncDb {
  Database? _db;

  Future<Database> get database async {
    if (_db != null) return _db!;
    final dbPath = join(await getDatabasesPath(), 'swordnex_offline.db');
    _db = await openDatabase(
      dbPath,
      version: 1,
      onCreate: (db, version) async {
        await db.execute('''
          CREATE TABLE pending_attendance (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            classId TEXT NOT NULL,
            date TEXT NOT NULL,
            payloadJson TEXT NOT NULL,
            createdAt TEXT NOT NULL,
            synced INTEGER DEFAULT 0
          )
        ''');
      },
    );
    return _db!;
  }

  Future<void> queueAttendance(String classId, String date, List<Map<String, dynamic>> records) async {
    final db = await database;
    await db.insert('pending_attendance', {
      'classId': classId,
      'date': date,
      'payloadJson': jsonEncode(records),
      'createdAt': DateTime.now().toIso8601String(),
      'synced': 0,
    });
  }

  Future<int> syncPendingAttendance(ApiClient client) async {
    final db = await database;
    final rows = await db.query('pending_attendance', where: 'synced = ?', whereArgs: [0]);
    int syncedCount = 0;

    for (final row in rows) {
      try {
        final records = jsonDecode(row['payloadJson'] as String);
        await client.dio.post('/academics/attendance/bulk', data: {
          'classId': row['classId'],
          'date': row['date'],
          'method': 'OFFLINE_SYNC',
          'records': records,
        });
        await db.update('pending_attendance', {'synced': 1}, where: 'id = ?', whereArgs: [row['id']]);
        syncedCount++;
      } catch (_) {
        // Keep queued until network & auth are restored
      }
    }
    return syncedCount;
  }
}
