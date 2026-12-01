import React, { useEffect, useState } from 'react';
import { apiClient } from '../../api/client';
import { BookOpen, CalendarCheck, CreditCard, MessageSquare, Users, ClipboardList, CalendarClock } from 'lucide-react';

export const DedicatedRolePortals: React.FC<{ user: any }> = ({ user }) => {
  const role = user?.role || 'INSTITUTION_ADMIN';
  const [classes, setClasses] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [exams, setExams] = useState<any[]>([]);
  const [meetings, setMeetings] = useState<any[]>([]);
  const [hwTitle, setHwTitle] = useState('');
  const [hwMsg, setHwMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiClient.get('/academics/classes').catch(() => ({ data: [] })),
      apiClient.get('/academics/assignments').catch(() => ({ data: [] })),
      apiClient.get('/academics/exams').catch(() => ({ data: [] })),
      apiClient.get('/v6/meetings').catch(() => ({ data: [] })),
    ]).then(([c, a, e, m]) => {
      if (!active) return;
      setClasses(c.data?.data || c.data || []);
      setAssignments(a.data?.data || a.data || []);
      setExams(e.data?.data || e.data || []);
      setMeetings(m.data || []);
    });
    return () => { active = false; };
  }, [role]);

  const createHomework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hwTitle.trim() || !classes[0]?.id) return;
    await apiClient.post('/academics/assignments', {
      classId: classes[0].id,
      title: hwTitle,
      dueDate: new Date(Date.now() + 2 * 86400000).toISOString(),
    });
    setHwMsg(`Homework "${hwTitle}" assigned.`);
    setHwTitle('');
    const res = await apiClient.get('/academics/assignments').catch(() => ({ data: [] }));
    setAssignments(res.data?.data || res.data || []);
  };

  if (role === 'TEACHER' || role === 'CLASS_TEACHER' || role === 'SUBJECT_TEACHER' || role === 'FACULTY') {
    return (
      <div className="rounded-xl border border-sky-500/30 bg-white dark:bg-slate-900/60 p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold flex items-center gap-2 text-sky-600 dark:text-sky-400">
            <BookOpen className="h-4 w-4" />
            <span>Dedicated Teacher & Faculty Portal</span>
          </h3>
          <span className="rounded bg-sky-500/10 px-2 py-0.5 font-semibold text-sky-500">{classes.length} Classes</span>
        </div>
        {hwMsg && <div className="rounded bg-emerald-500/10 px-3 py-1.5 text-emerald-500">{hwMsg}</div>}
        <form onSubmit={createHomework} className="flex gap-2">
          <input
            value={hwTitle}
            onChange={(e) => setHwTitle(e.target.value)}
            placeholder="Assign daily homework title..."
            className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-1.5"
          />
          <button type="submit" className="rounded-lg bg-sky-600 px-3 py-1.5 font-semibold text-white">Assign Homework</button>
        </form>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
            <p className="text-slate-400">Active Homework</p>
            <p className="text-lg font-bold">{assignments.length}</p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
            <p className="text-slate-400">Scheduled Exams</p>
            <p className="text-lg font-bold">{exams.length}</p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
            <p className="text-slate-400">Upcoming Meetings</p>
            <p className="text-lg font-bold">{meetings.length}</p>
          </div>
        </div>
      </div>
    );
  }

  if (role === 'STUDENT') {
    return (
      <div className="rounded-xl border border-emerald-500/30 bg-white dark:bg-slate-900/60 p-5 space-y-3 text-xs">
        <h3 className="text-sm font-bold flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
          <ClipboardList className="h-4 w-4" />
          <span>Dedicated Student Learning & Fee Portal</span>
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
            <p className="text-slate-400 flex items-center gap-1"><CalendarCheck className="h-3 w-3" /> Attendance</p>
            <p className="text-base font-bold">Live Sync</p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
            <p className="text-slate-400 flex items-center gap-1"><BookOpen className="h-3 w-3" /> Homework</p>
            <p className="text-base font-bold">{assignments.length}</p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
            <p className="text-slate-400 flex items-center gap-1"><CreditCard className="h-3 w-3" /> Exams</p>
            <p className="text-base font-bold">{exams.length}</p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
            <p className="text-slate-400 flex items-center gap-1"><MessageSquare className="h-3 w-3" /> Meetings</p>
            <p className="text-base font-bold">{meetings.length}</p>
          </div>
        </div>
      </div>
    );
  }

  if (role === 'PARENT') {
    return (
      <div className="rounded-xl border border-purple-500/30 bg-white dark:bg-slate-900/60 p-5 space-y-3 text-xs">
        <h3 className="text-sm font-bold flex items-center gap-2 text-purple-600 dark:text-purple-400">
          <Users className="h-4 w-4" />
          <span>Dedicated Parent & Guardian Portal</span>
        </h3>
        <p className="text-slate-500">Scoped strictly to linked children: attendance alerts, daily homework, fee balances, and PTM bookings.</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
            <p className="text-slate-400">Child Homework</p>
            <p className="text-base font-bold">{assignments.length}</p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
            <p className="text-slate-400">Upcoming Exams</p>
            <p className="text-base font-bold">{exams.length}</p>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
            <p className="text-slate-400 flex items-center gap-1"><CalendarClock className="h-3 w-3" /> PTM Bookings</p>
            <p className="text-base font-bold">{meetings.length}</p>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
