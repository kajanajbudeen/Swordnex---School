import React, { useEffect, useState } from 'react';
import { apiClient } from '../../api/client';
import { Plus, Search, CheckSquare } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const StudentsAdmissionsPanel: React.FC = () => {
  const { globalSearch } = useApp();
  const [students, setStudents] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [admissions, setAdmissions] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newStudent, setNewStudent] = useState({ admissionNo: '', firstName: '', lastName: '', gender: 'MALE', dateOfBirth: '2011-05-15', classId: '', guardianName: '' });
  const [newAdm, setNewAdm] = useState({ candidateName: '', email: '', phone: '', applyingFor: 'Grade 10' });

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const q = search || globalSearch;
      const [sRes, aRes, cRes] = await Promise.all([
        apiClient.get('/students', { params: { search: q, page, limit: 10 } }),
        apiClient.get('/students/admissions/pipeline'),
        apiClient.get('/academics/classes'),
      ]);
      setStudents(sRes.data?.items || []);
      setTotal(sRes.data?.total || 0);
      setAdmissions(aRes.data || []);
      setClasses(cRes.data || []);
    } catch (e: any) {
      setError(e.response?.data?.message || 'Failed to load students & admissions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [page, search, globalSearch]);

  const createStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.post('/students', newStudent);
    setNewStudent({ admissionNo: '', firstName: '', lastName: '', gender: 'MALE', dateOfBirth: '2011-05-15', classId: '', guardianName: '' });
    load();
  };

  const bulkActivate = async (status: string) => {
    await Promise.all(selected.map((id) => apiClient.patch(`/students/${id}/status`, { status })));
    setSelected([]);
    load();
  };

  const createAdmission = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.post('/students/admissions', newAdm);
    setNewAdm({ candidateName: '', email: '', phone: '', applyingFor: 'Grade 10' });
    load();
  };

  const enrollAdmission = async (id: string) => {
    await apiClient.patch(`/students/admissions/${id}/stage`, { stage: 'ENROLLED' });
    load();
  };

  return (
    <div className="space-y-6">
      {error && <div className="p-3 rounded-lg bg-red-500/10 text-red-500 text-xs">{error}</div>}

      <div className="grid lg:grid-cols-2 gap-6">
        <form onSubmit={createStudent} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-5 space-y-3 text-xs">
          <h3 className="text-sm font-bold flex items-center gap-2"><Plus className="h-4 w-4 text-emerald-500" /> Enroll Student (SIS)</h3>
          <div className="grid grid-cols-2 gap-2">
            <input required placeholder="Admission No (e.g. SN-2026-101)" value={newStudent.admissionNo} onChange={(e) => setNewStudent({ ...newStudent, admissionNo: e.target.value })} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
            <select value={newStudent.classId} onChange={(e) => setNewStudent({ ...newStudent, classId: e.target.value })} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2">
              <option value="">Select Class (Optional)</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input required placeholder="First Name" value={newStudent.firstName} onChange={(e) => setNewStudent({ ...newStudent, firstName: e.target.value })} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
            <input required placeholder="Last Name" value={newStudent.lastName} onChange={(e) => setNewStudent({ ...newStudent, lastName: e.target.value })} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
            <input placeholder="Guardian Name" value={newStudent.guardianName} onChange={(e) => setNewStudent({ ...newStudent, guardianName: e.target.value })} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
            <select value={newStudent.gender} onChange={(e) => setNewStudent({ ...newStudent, gender: e.target.value })} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2">
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
          <button type="submit" className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white">Enroll Student</button>
        </form>

        <form onSubmit={createAdmission} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-5 space-y-3 text-xs">
          <h3 className="text-sm font-bold flex items-center gap-2"><Plus className="h-4 w-4 text-teal-500" /> Admissions CRM Application</h3>
          <div className="grid grid-cols-2 gap-2">
            <input required placeholder="Candidate Name" value={newAdm.candidateName} onChange={(e) => setNewAdm({ ...newAdm, candidateName: e.target.value })} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
            <input required type="email" placeholder="Email" value={newAdm.email} onChange={(e) => setNewAdm({ ...newAdm, email: e.target.value })} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
            <input required placeholder="Phone" value={newAdm.phone} onChange={(e) => setNewAdm({ ...newAdm, phone: e.target.value })} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
            <input required placeholder="Applying For" value={newAdm.applyingFor} onChange={(e) => setNewAdm({ ...newAdm, applyingFor: e.target.value })} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
          </div>
          <button type="submit" className="rounded-lg bg-teal-600 px-4 py-2 font-semibold text-white">Create Application</button>
        </form>
      </div>

      {/* Searchable, Paginated Student Table with Bulk Action */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="relative w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input placeholder="Filter students..." value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-1.5 pl-8 pr-3 text-xs" />
          </div>
          {selected.length > 0 && (
            <div className="flex items-center gap-2 text-xs">
              <span>{selected.length} selected</span>
              <button onClick={() => bulkActivate('ACTIVE')} className="px-2.5 py-1 rounded bg-emerald-600 text-white">Set ACTIVE</button>
              <button onClick={() => bulkActivate('ALUMNI')} className="px-2.5 py-1 rounded bg-slate-700 text-white">Promote ALUMNI</button>
            </div>
          )}
        </div>

        {loading ? (
          <p className="text-xs text-slate-400">Loading students...</p>
        ) : students.length === 0 ? (
          <p className="text-xs text-slate-400">No students match filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-400">
                <tr>
                  <th className="py-2 px-2"><CheckSquare className="h-3.5 w-3.5" /></th>
                  <th className="py-2 px-2">Admission No</th>
                  <th className="py-2 px-2">Name</th>
                  <th className="py-2 px-2">Class</th>
                  <th className="py-2 px-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {students.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 px-2">
                      <input
                        type="checkbox"
                        checked={selected.includes(s.id)}
                        onChange={(e) => setSelected(e.target.checked ? [...selected, s.id] : selected.filter((x) => x !== s.id))}
                      />
                    </td>
                    <td className="py-2 px-2 font-mono text-emerald-600 dark:text-emerald-400">{s.admissionNo}</td>
                    <td className="py-2 px-2 font-medium">{s.firstName} {s.lastName}</td>
                    <td className="py-2 px-2">{s.class?.name || 'Unassigned'}</td>
                    <td className="py-2 px-2">{s.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between mt-3 text-xs text-slate-500">
          <span>Total: {total}</span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="px-2 py-1 rounded border disabled:opacity-40">Prev</button>
            <span>Page {page}</span>
            <button disabled={page * 10 >= total} onClick={() => setPage(page + 1)} className="px-2 py-1 rounded border disabled:opacity-40">Next</button>
          </div>
        </div>
      </div>

      {/* Admissions Pipeline */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-5">
        <h3 className="text-sm font-bold mb-3">Admissions Pipeline ({admissions.length})</h3>
        <div className="space-y-2 text-xs">
          {admissions.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div>
                <span className="font-mono text-teal-500">{a.applicationNumber}</span> • <strong>{a.candidateName}</strong> ({a.applyingFor})
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800">{a.stage}</span>
                {a.stage !== 'ENROLLED' && (
                  <button onClick={() => enrollAdmission(a.id)} className="px-2.5 py-1 rounded bg-emerald-600 text-white">Convert to Student</button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const AcademicsLmsPanel: React.FC = () => {
  const [classes, setClasses] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [courses, setCourses] = useState<any[]>([]);
  const [exams, setExams] = useState<any[]>([]);
  const [lms, setLms] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [scales, setScales] = useState<any[]>([]);
  const [clsForm, setClsForm] = useState({ name: '', code: '', gradeLevel: 10, sectionName: 'A' });
  const [lmsForm, setLmsForm] = useState({ title: '', description: '' });
  const [courseForm, setCourseForm] = useState({ name: '', code: '', degreeType: 'UG', totalCredits: 160 });

  const load = async () => {
    const [c, s, co, e, l, a, g] = await Promise.all([
      apiClient.get('/academics/classes'),
      apiClient.get('/academics/subjects'),
      apiClient.get('/academics/courses'),
      apiClient.get('/academics/exams'),
      apiClient.get('/academics/lms/courses'),
      apiClient.get('/academics/assignments'),
      apiClient.get('/academics/grading-scales'),
    ]);
    setClasses(c.data || []);
    setSubjects(s.data || []);
    setCourses(co.data || []);
    setExams(e.data || []);
    setLms(l.data || []);
    setAssignments(a.data || []);
    setScales(g.data || []);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const addClass = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.post('/academics/classes', clsForm);
    setClsForm({ name: '', code: '', gradeLevel: 10, sectionName: 'A' });
    load();
  };

  const addLms = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.post('/academics/lms/courses', lmsForm);
    setLmsForm({ title: '', description: '' });
    load();
  };

  const addCollegeCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.post('/academics/courses', courseForm);
    setCourseForm({ name: '', code: '', degreeType: 'UG', totalCredits: 160 });
    load();
  };

  return (
    <div className="space-y-6 text-xs">
      <div className="grid md:grid-cols-3 gap-4">
        <form onSubmit={addClass} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 space-y-2">
          <h3 className="font-bold text-sm">Create K-12 Class / Section</h3>
          <input required placeholder="Class Name (e.g. Grade 12)" value={clsForm.name} onChange={(e) => setClsForm({ ...clsForm, name: e.target.value })} className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5" />
          <input required placeholder="Code (e.g. G12)" value={clsForm.code} onChange={(e) => setClsForm({ ...clsForm, code: e.target.value })} className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5" />
          <button type="submit" className="w-full rounded bg-emerald-600 py-1.5 font-semibold text-white">Create Class</button>
        </form>

        <form onSubmit={addCollegeCourse} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 space-y-2">
          <h3 className="font-bold text-sm">College / University Degree (CBCS)</h3>
          <input required placeholder="Program (e.g. B.Tech CSE)" value={courseForm.name} onChange={(e) => setCourseForm({ ...courseForm, name: e.target.value })} className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5" />
          <input required placeholder="Code (e.g. BTECH-CSE)" value={courseForm.code} onChange={(e) => setCourseForm({ ...courseForm, code: e.target.value })} className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5" />
          <button type="submit" className="w-full rounded bg-teal-600 py-1.5 font-semibold text-white">Add Degree Program</button>
        </form>

        <form onSubmit={addLms} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 space-y-2">
          <h3 className="font-bold text-sm">Publish LMS Course</h3>
          <input required placeholder="Course Title" value={lmsForm.title} onChange={(e) => setLmsForm({ ...lmsForm, title: e.target.value })} className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5" />
          <input required placeholder="Description" value={lmsForm.description} onChange={(e) => setLmsForm({ ...lmsForm, description: e.target.value })} className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5" />
          <button type="submit" className="w-full rounded bg-cyan-600 py-1.5 font-semibold text-white">Create LMS Course</button>
        </form>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4">
          <h4 className="font-bold text-sm mb-2">Classes ({classes.length}) • Subjects ({subjects.length}) • Degrees ({courses.length})</h4>
          <div className="space-y-1.5">
            {classes.map((c) => <div key={c.id} className="p-2 rounded bg-slate-50 dark:bg-slate-950">{c.name} ({c.code}) — {c._count?.students || 0} students</div>)}
            {courses.map((co) => <div key={co.id} className="p-2 rounded bg-teal-500/5 border border-teal-500/20">{co.name} [{co.degreeType}, {co.totalCredits} credits]</div>)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4">
          <h4 className="font-bold text-sm mb-2">LMS ({lms.length}) • Exams ({exams.length}) • Grading Scales ({scales.length}) • Homework ({assignments.length})</h4>
          <div className="space-y-1.5">
            {scales.map((g) => <div key={g.id} className="p-2 rounded bg-emerald-500/5 border border-emerald-500/20">{g.name} ({g.boardOrBody}) {g.isDefault ? '• DEFAULT' : ''}</div>)}
            {lms.map((l) => <div key={l.id} className="p-2 rounded bg-slate-50 dark:bg-slate-950">{l.title} — {l.lessons?.length || 0} lessons</div>)}
          </div>
        </div>
      </div>
    </div>
  );
};
