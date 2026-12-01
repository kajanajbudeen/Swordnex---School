import React, { useEffect, useState } from 'react';
import { apiClient } from '../../api/client';
import { CreditCard, MessageSquare, CalendarClock, BellRing, Lock, Unlock } from 'lucide-react';

export const V6OperationsPanels: React.FC = () => {
  const [subData, setSubData] = useState<any>(null);
  const [rooms, setRooms] = useState<any[]>([]);
  const [activeRoom, setActiveRoom] = useState<string | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [msgText, setMsgText] = useState('');
  const [meetings, setMeetings] = useState<any[]>([]);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const loadAll = async () => {
    const [s, r, m] = await Promise.all([
      apiClient.get('/v6/subscriptions/my').catch(() => ({ data: null })),
      apiClient.get('/v6/chats/rooms').catch(() => ({ data: [] })),
      apiClient.get('/v6/meetings').catch(() => ({ data: [] })),
    ]);
    setSubData(s.data);
    setRooms(r.data || []);
    setMeetings(m.data || []);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const loadMessages = async (roomId: string) => {
    setActiveRoom(roomId);
    const res = await apiClient.get(`/v6/chats/rooms/${roomId}/messages`).catch(() => ({ data: [] }));
    setMessages(res.data || []);
  };

  const sendMessage = async () => {
    if (!activeRoom || !msgText.trim()) return;
    await apiClient.post(`/v6/chats/rooms/${activeRoom}/messages`, { content: msgText });
    setMsgText('');
    loadMessages(activeRoom);
  };

  const runReminders = async () => {
    const res = await apiClient.post('/v6/finance/reminders/run');
    setStatusNote(`Fee Reminders: ${res.data?.sentCount} sent, ${res.data?.blockedCount} blocked (missing external creds), ${res.data?.skippedPaidCount} skipped (zero balance).`);
  };

  return (
    <div className="space-y-4 text-xs">
      {statusNote && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-emerald-700 dark:text-emerald-300">
          {statusNote}
        </div>
      )}

      {/* Subscription & Fee Reminders */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 space-y-2">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-emerald-500" />
            <span>Institution Subscription (Monthly / Yearly)</span>
          </h3>
          <p className="text-slate-500">
            Active Plan: <strong>{subData?.subscription?.plan?.name || 'Trial / Unassigned'}</strong> ({subData?.subscription?.billingCycle || 'MONTHLY'})
          </p>
          <div className="flex flex-wrap gap-2">
            {(subData?.availablePlans || []).map((p: any) => (
              <button
                key={p.code}
                onClick={async () => {
                  await apiClient.post('/v6/subscriptions/checkout', { planCode: p.code, billingCycle: 'YEARLY' });
                  setStatusNote(`Subscribed to ${p.name} (YEARLY) with GST invoice.`);
                  loadAll();
                }}
                className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-medium text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/20"
              >
                {p.name} (₹{p.annualPrice}/yr)
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 space-y-2">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <BellRing className="h-4 w-4 text-amber-500" />
            <span>Automatic Fee Reminders</span>
          </h3>
          <p className="text-slate-500">Dispatches due reminders for students with non-zero ledger balances.</p>
          <button
            onClick={runReminders}
            className="rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-500"
          >
            Run Due Fee Reminders Now
          </button>
        </div>
      </div>

      {/* Classroom & Parent Chats + Meetings */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-sky-500" />
              <span>Classroom, Parent & Staff Chats ({rooms.length})</span>
            </h3>
            <button
              onClick={async () => {
                await apiClient.post('/v6/chats/rooms', { roomType: 'CLASSROOM', name: 'Grade 10 - Class Room' });
                loadAll();
              }}
              className="rounded bg-sky-600 px-2 py-1 text-white"
            >
              + New Room
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {rooms.map((r) => (
              <button
                key={r.id}
                onClick={() => loadMessages(r.id)}
                className={`rounded px-2 py-1 border ${activeRoom === r.id ? 'border-sky-500 bg-sky-500/10' : 'border-slate-300 dark:border-slate-700'}`}
              >
                {r.name} {r.isLocked ? <Lock className="inline h-3 w-3" /> : <Unlock className="inline h-3 w-3 opacity-40" />}
              </button>
            ))}
          </div>
          {activeRoom && (
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="max-h-32 overflow-y-auto space-y-1">
                {messages.map((m) => (
                  <div key={m.id} className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-1">
                    <span className="font-semibold text-sky-500">{m.senderRole}: </span>
                    <span>{m.content}</span>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder="Write a message..."
                  className="flex-1 rounded border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-1"
                />
                <button onClick={sendMessage} className="rounded bg-emerald-600 px-3 py-1 text-white">Send</button>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-purple-500" />
              <span>Meetings & PTM Appointments ({meetings.length})</span>
            </h3>
            <button
              onClick={async () => {
                await apiClient.post('/v6/meetings', {
                  meetingType: 'PTM',
                  title: 'Parent-Teacher Progress Review',
                  scheduledAt: new Date(Date.now() + 86400000).toISOString(),
                  mode: 'IN_PERSON',
                });
                loadAll();
              }}
              className="rounded bg-purple-600 px-2 py-1 text-white"
            >
              + Schedule Meeting
            </button>
          </div>
          <div className="space-y-1 max-h-36 overflow-y-auto">
            {meetings.map((m) => (
              <div key={m.id} className="flex items-center justify-between rounded border border-slate-200 dark:border-slate-800 px-2 py-1">
                <span>{m.title} ({m.meetingType})</span>
                <span className="text-emerald-500 font-semibold">{m.status}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
