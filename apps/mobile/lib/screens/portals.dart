import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/offline_sync_db.dart';
import '../providers/auth_provider.dart';

class PortalShell extends ConsumerStatefulWidget {
  const PortalShell({super.key});

  @override
  ConsumerState<PortalShell> createState() => _PortalShellState();
}

class _PortalShellState extends ConsumerState<PortalShell> {
  int _tab = 0;
  final OfflineSyncDb _offlineDb = OfflineSyncDb();
  String _statusMsg = 'Ready';

  Future<void> _syncOffline() async {
    final synced = await _offlineDb.syncPendingAttendance(ref.read(apiClientProvider));
    setState(() => _statusMsg = 'Synced $synced offline attendance batch(es)');
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(authProvider);
    final role = auth.user?['role'] ?? 'STUDENT';

    final pages = [
      _buildDashboard(role),
      _buildAcademicsTab(),
      _buildFinanceAndTransportTab(),
      _buildAiTutorTab(),
    ];

    return Scaffold(
      appBar: AppBar(
        title: Text('EduOS ($role)'),
        actions: [
          IconButton(icon: const Icon(Icons.sync), onPressed: _syncOffline, tooltip: 'Sync Offline Data'),
          IconButton(icon: const Icon(Icons.logout), onPressed: () => ref.read(authProvider.notifier).logout()),
        ],
      ),
      body: Column(
        children: [
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
            color: const Color(0xFF10B981).withOpacity(0.15),
            child: Text(_statusMsg, style: const TextStyle(fontSize: 12)),
          ),
          Expanded(child: pages[_tab]),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.dashboard), label: 'Portal'),
          NavigationDestination(icon: Icon(Icons.book), label: 'Academics'),
          NavigationDestination(icon: Icon(Icons.directions_bus), label: 'Fees & GPS'),
          NavigationDestination(icon: Icon(Icons.auto_awesome), label: 'AI Tutor'),
        ],
      ),
    );
  }

  Widget _buildDashboard(String role) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: ListTile(
            leading: const Icon(Icons.verified_user, color: Color(0xFF10B981)),
            title: Text('Active Role Portal: $role'),
            subtitle: const Text('Supports Student, Parent, Teacher & Management workflows'),
          ),
        ),
        const SizedBox(height: 12),
        const Card(child: ListTile(leading: Icon(Icons.notifications_active), title: Text('Push Notifications'), subtitle: Text('FCM channel configured in manifest & Info.plist'))),
        Card(
          child: ListTile(
            leading: const Icon(Icons.delete_forever, color: Colors.redAccent),
            title: const Text('DPDP Account & Data Erasure Request'),
            subtitle: const Text('Submit lawful data deletion or access request'),
            onTap: () async {
              await ref.read(apiClientProvider).dio.post('/enterprise/privacy/requests', data: {
                'requestType': 'ERASURE',
                'details': 'Mobile user requested account deletion review',
              });
              if (mounted) {
                setState(() => _statusMsg = 'Account erasure request submitted for DPDP review.');
              }
            },
          ),
        ),
      ],
    );
  }

  Widget _buildAcademicsTab() {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: const [
        Card(child: ListTile(leading: Icon(Icons.schedule), title: Text('Class Timetable'), subtitle: Text('Connected to /api/v1/academics/timetable'))),
        Card(child: ListTile(leading: Icon(Icons.assignment), title: Text('Homework & Assignments'), subtitle: Text('Connected to /api/v1/academics/assignments'))),
        Card(child: ListTile(leading: Icon(Icons.grade), title: Text('Examination Results'), subtitle: Text('Connected to /api/v1/academics/exams'))),
        Card(child: ListTile(leading: Icon(Icons.fact_check), title: Text('Offline Attendance Queue'), subtitle: Text('SQLite local capture + /academics/attendance/bulk sync'))),
      ],
    );
  }

  Widget _buildFinanceAndTransportTab() {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: const [
        Card(child: ListTile(leading: Icon(Icons.payments), title: Text('Online Fee Payment'), subtitle: Text('Razorpay / Cashfree order flow via /api/v1/finance/orders'))),
        Card(child: ListTile(leading: Icon(Icons.gps_fixed), title: Text('Live School Bus GPS'), subtitle: Text('Connected to /api/v1/ops/transport/vehicles'))),
      ],
    );
  }

  Widget _buildAiTutorTab() {
    return const Padding(
      padding: EdgeInsets.all(16),
      child: Card(
        child: ListTile(
          leading: Icon(Icons.psychology, color: Color(0xFF10B981)),
          title: Text('SwordNex AI Tutor (EN / தமிழ்)'),
          subtitle: Text('Child-safe & PII-redacted assistant via /api/v1/ai/generate'),
        ),
      ),
    );
  }
}
