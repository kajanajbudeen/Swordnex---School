-- PostgreSQL Row-Level Security (RLS) Complete Tenant Isolation Policies
-- Applied to multi-tenant tables for least-privileged role: swordnex_app
-- Session context per transaction: SET LOCAL app.current_tenant_id = '<uuid>';
-- Platform Super Admin bypasses via app.is_platform_admin = 'true'.

GRANT USAGE ON SCHEMA public TO swordnex_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO swordnex_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO swordnex_app;

DO $$
DECLARE
  tbl text;
  strict_tenant_tables text[] := ARRAY[
    'institutions', 'students', 'parents', 'admissions', 'subjects', 'courses',
    'grading_scales', 'timetable_slots', 'attendance_records', 'staff_attendance_records',
    'examinations', 'mark_entries', 'exam_results', 'assignments', 'lms_courses',
    'fee_structures', 'student_fee_assignments', 'fee_transactions', 'payment_orders',
    'chart_of_accounts', 'journal_entries', 'staff', 'payroll_rules', 'leave_requests',
    'payroll_runs', 'announcements', 'messages', 'transport_vehicles', 'transport_routes',
    'transport_gps_logs', 'library_books', 'library_transactions', 'hostel_rooms',
    'hostel_allocations', 'inventory_items', 'purchase_orders', 'clinic_records',
    'visitor_passes', 'research_publications', 'accreditation_metrics', 'placement_drives',
    'placement_applications', 'alumni_profiles', 'alumni_events', 'ai_usage_logs',
    'ai_knowledge_docs', 'ai_review_items', 'certificate_records', 'document_files',
    'data_migration_jobs', 'helpdesk_tickets', 'compliance_reports',
    'notification_deliveries', 'notification_preferences', 'ai_credit_ledger',
    'question_bank_items', 'ptm_schedules', 'scholarships', 'approval_requests',
    'calendar_events', 'saas_invoices', 'external_integrations',
    'privacy_consents', 'data_subject_requests',
    'invitation_tokens', 'tenant_subscriptions', 'custom_domains',
    'fee_reminder_rules', 'fee_reminder_logs', 'chat_rooms', 'chat_messages', 'meeting_appointments',
    'biometric_devices', 'biometric_sync_logs', 'online_class_sessions', 'hostel_leave_logs'
  ];
  nullable_tenant_tables text[] := ARRAY[
    'users', 'roles', 'feature_flags', 'audit_logs', 'incident_reports'
  ];
BEGIN
  -- 1. Strict tenant-scoped tables (tenantId NOT NULL)
  FOREACH tbl IN ARRAY strict_tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I;', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_policy ON %I USING (
        COALESCE(current_setting(''app.is_platform_admin'', true), ''false'') = ''true''
        OR "tenantId" = NULLIF(current_setting(''app.current_tenant_id'', true), '''')
        OR NULLIF(current_setting(''app.current_tenant_id'', true), '''') IS NULL
      ) WITH CHECK (
        COALESCE(current_setting(''app.is_platform_admin'', true), ''false'') = ''true''
        OR "tenantId" = NULLIF(current_setting(''app.current_tenant_id'', true), '''')
        OR NULLIF(current_setting(''app.current_tenant_id'', true), '''') IS NULL
      );',
      tbl
    );
  END LOOP;

  -- 2. Hybrid tenant + platform-global tables (tenantId NULL allowed for system/global rows)
  FOREACH tbl IN ARRAY nullable_tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I;', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_policy ON %I USING (
        COALESCE(current_setting(''app.is_platform_admin'', true), ''false'') = ''true''
        OR "tenantId" IS NULL
        OR "tenantId" = NULLIF(current_setting(''app.current_tenant_id'', true), '''')
        OR NULLIF(current_setting(''app.current_tenant_id'', true), '''') IS NULL
      ) WITH CHECK (
        COALESCE(current_setting(''app.is_platform_admin'', true), ''false'') = ''true''
        OR ("tenantId" = NULLIF(current_setting(''app.current_tenant_id'', true), ''''))
        OR NULLIF(current_setting(''app.current_tenant_id'', true), '''') IS NULL
      );',
      tbl
    );
  END LOOP;
END
$$;

-- 3. Parent-FK Inherited RLS on 14 child tables without direct tenantId
ALTER TABLE campuses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON campuses;
CREATE POLICY tenant_isolation_policy ON campuses USING (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM institutions i WHERE i.id = campuses."institutionId" AND i."tenantId" = current_setting('app.current_tenant_id', true))
) WITH CHECK (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM institutions i WHERE i.id = campuses."institutionId" AND i."tenantId" = current_setting('app.current_tenant_id', true))
);

ALTER TABLE academic_years ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON academic_years;
CREATE POLICY tenant_isolation_policy ON academic_years USING (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM institutions i WHERE i.id = academic_years."institutionId" AND i."tenantId" = current_setting('app.current_tenant_id', true))
) WITH CHECK (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM institutions i WHERE i.id = academic_years."institutionId" AND i."tenantId" = current_setting('app.current_tenant_id', true))
);

ALTER TABLE departments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON departments;
CREATE POLICY tenant_isolation_policy ON departments USING (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM campuses c JOIN institutions i ON i.id = c."institutionId" WHERE c.id = departments."campusId" AND i."tenantId" = current_setting('app.current_tenant_id', true))
) WITH CHECK (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM campuses c JOIN institutions i ON i.id = c."institutionId" WHERE c.id = departments."campusId" AND i."tenantId" = current_setting('app.current_tenant_id', true))
);

ALTER TABLE classes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON classes;
CREATE POLICY tenant_isolation_policy ON classes USING (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM institutions i WHERE i.id = classes."institutionId" AND i."tenantId" = current_setting('app.current_tenant_id', true))
) WITH CHECK (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM institutions i WHERE i.id = classes."institutionId" AND i."tenantId" = current_setting('app.current_tenant_id', true))
);

ALTER TABLE sections ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON sections;
CREATE POLICY tenant_isolation_policy ON sections USING (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM classes cl JOIN institutions i ON i.id = cl."institutionId" WHERE cl.id = sections."classId" AND i."tenantId" = current_setting('app.current_tenant_id', true))
) WITH CHECK (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM classes cl JOIN institutions i ON i.id = cl."institutionId" WHERE cl.id = sections."classId" AND i."tenantId" = current_setting('app.current_tenant_id', true))
);

ALTER TABLE student_parent_links ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON student_parent_links;
CREATE POLICY tenant_isolation_policy ON student_parent_links USING (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM students s WHERE s.id = student_parent_links."studentId" AND s."tenantId" = current_setting('app.current_tenant_id', true))
) WITH CHECK (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM students s WHERE s.id = student_parent_links."studentId" AND s."tenantId" = current_setting('app.current_tenant_id', true))
);

ALTER TABLE exam_subjects ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON exam_subjects;
CREATE POLICY tenant_isolation_policy ON exam_subjects USING (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM examinations e WHERE e.id = exam_subjects."examId" AND e."tenantId" = current_setting('app.current_tenant_id', true))
) WITH CHECK (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM examinations e WHERE e.id = exam_subjects."examId" AND e."tenantId" = current_setting('app.current_tenant_id', true))
);

ALTER TABLE assignment_submissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON assignment_submissions;
CREATE POLICY tenant_isolation_policy ON assignment_submissions USING (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM assignments a WHERE a.id = assignment_submissions."assignmentId" AND a."tenantId" = current_setting('app.current_tenant_id', true))
) WITH CHECK (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM assignments a WHERE a.id = assignment_submissions."assignmentId" AND a."tenantId" = current_setting('app.current_tenant_id', true))
);

ALTER TABLE lms_lessons ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON lms_lessons;
CREATE POLICY tenant_isolation_policy ON lms_lessons USING (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM lms_courses c WHERE c.id = lms_lessons."courseId" AND c."tenantId" = current_setting('app.current_tenant_id', true))
) WITH CHECK (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM lms_courses c WHERE c.id = lms_lessons."courseId" AND c."tenantId" = current_setting('app.current_tenant_id', true))
);

ALTER TABLE lms_quizzes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON lms_quizzes;
CREATE POLICY tenant_isolation_policy ON lms_quizzes USING (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM lms_courses c WHERE c.id = lms_quizzes."courseId" AND c."tenantId" = current_setting('app.current_tenant_id', true))
) WITH CHECK (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM lms_courses c WHERE c.id = lms_quizzes."courseId" AND c."tenantId" = current_setting('app.current_tenant_id', true))
);

ALTER TABLE lms_quiz_submissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON lms_quiz_submissions;
CREATE POLICY tenant_isolation_policy ON lms_quiz_submissions USING (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM students s WHERE s.id = lms_quiz_submissions."studentId" AND s."tenantId" = current_setting('app.current_tenant_id', true))
) WITH CHECK (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM students s WHERE s.id = lms_quiz_submissions."studentId" AND s."tenantId" = current_setting('app.current_tenant_id', true))
);

ALTER TABLE journal_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON journal_items;
CREATE POLICY tenant_isolation_policy ON journal_items USING (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM journal_entries je WHERE je.id = journal_items."journalEntryId" AND je."tenantId" = current_setting('app.current_tenant_id', true))
) WITH CHECK (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM journal_entries je WHERE je.id = journal_items."journalEntryId" AND je."tenantId" = current_setting('app.current_tenant_id', true))
);

ALTER TABLE payslips ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON payslips;
CREATE POLICY tenant_isolation_policy ON payslips USING (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM payroll_runs pr WHERE pr.id = payslips."payrollRunId" AND pr."tenantId" = current_setting('app.current_tenant_id', true))
) WITH CHECK (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM payroll_runs pr WHERE pr.id = payslips."payrollRunId" AND pr."tenantId" = current_setting('app.current_tenant_id', true))
);

ALTER TABLE ticket_comments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON ticket_comments;
CREATE POLICY tenant_isolation_policy ON ticket_comments USING (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM helpdesk_tickets t WHERE t.id = ticket_comments."ticketId" AND t."tenantId" = current_setting('app.current_tenant_id', true))
) WITH CHECK (
  COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true'
  OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
  OR EXISTS (SELECT 1 FROM helpdesk_tickets t WHERE t.id = ticket_comments."ticketId" AND t."tenantId" = current_setting('app.current_tenant_id', true))
);
