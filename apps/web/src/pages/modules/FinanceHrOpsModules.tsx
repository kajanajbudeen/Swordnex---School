import React, { useEffect, useState } from 'react';
import { apiClient } from '../../api/client';
import { LiveCommGpsPanel } from './V4EnterpriseModules';
import { V6OperationsPanels } from './V6OperationsPanels';

export const FinanceAccountingPanel: React.FC = () => {
  const [structures, setStructures] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [trialBalance, setTrialBalance] = useState<any>(null);
  const [balanceSheet, setBalanceSheet] = useState<any>(null);
  const [fsForm, setFsForm] = useState({ name: '', totalAmount: 25000, category: 'TUITION' });
  const [orderForm, setOrderForm] = useState({ studentId: '', feeStructureId: '', amount: 5000, gateway: 'RAZORPAY' });
  const [students, setStudents] = useState<any[]>([]);
  const [orderResult, setOrderResult] = useState<any>(null);

  const load = async () => {
    const [fs, tx, tb, bs, st] = await Promise.all([
      apiClient.get('/finance/fee-structures'),
      apiClient.get('/finance/transactions'),
      apiClient.get('/finance/reports/trial-balance').catch(() => ({ data: null })),
      apiClient.get('/finance/reports/balance-sheet').catch(() => ({ data: null })),
      apiClient.get('/students', { params: { limit: 50 } }),
    ]);
    setStructures(fs.data || []);
    setTransactions(tx.data || []);
    setTrialBalance(tb.data);
    setBalanceSheet(bs.data);
    setStudents(st.data?.items || []);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const addStructure = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.post('/finance/fee-structures', fsForm);
    setFsForm({ name: '', totalAmount: 25000, category: 'TUITION' });
    load();
  };

  const createOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiClient.post('/finance/orders', orderForm);
    setOrderResult(res.data);
    load();
  };

  return (
    <div className="space-y-6 text-xs">
      <div className="grid md:grid-cols-2 gap-4">
        <form onSubmit={addStructure} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 space-y-2">
          <h3 className="font-bold text-sm">Configure Fee Structure</h3>
          <input required placeholder="Fee Name (e.g. Term 1 Tuition)" value={fsForm.name} onChange={(e) => setFsForm({ ...fsForm, name: e.target.value })} className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5" />
          <input required type="number" placeholder="Amount" value={fsForm.totalAmount} onChange={(e) => setFsForm({ ...fsForm, totalAmount: Number(e.target.value) })} className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5" />
          <button type="submit" className="w-full rounded bg-emerald-600 py-1.5 font-semibold text-white">Save Fee Structure</button>
        </form>

        <form onSubmit={createOrder} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 space-y-2">
          <h3 className="font-bold text-sm">Create Gateway Payment Order (Razorpay / Cashfree Sandbox)</h3>
          <div className="grid grid-cols-2 gap-2">
            <select required value={orderForm.studentId} onChange={(e) => setOrderForm({ ...orderForm, studentId: e.target.value })} className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5">
              <option value="">Select Student</option>
              {students.map((s) => <option key={s.id} value={s.id}>{s.firstName} {s.lastName}</option>)}
            </select>
            <select required value={orderForm.feeStructureId} onChange={(e) => setOrderForm({ ...orderForm, feeStructureId: e.target.value })} className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5">
              <option value="">Select Fee Head</option>
              {structures.map((f) => <option key={f.id} value={f.id}>{f.name} (₹{f.totalAmount})</option>)}
            </select>
            <input required type="number" value={orderForm.amount} onChange={(e) => setOrderForm({ ...orderForm, amount: Number(e.target.value) })} className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5" />
            <select value={orderForm.gateway} onChange={(e) => setOrderForm({ ...orderForm, gateway: e.target.value })} className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5">
              <option value="RAZORPAY">Razorpay</option>
              <option value="CASHFREE">Cashfree</option>
            </select>
          </div>
          <button type="submit" className="w-full rounded bg-teal-600 py-1.5 font-semibold text-white">Generate Gateway Order</button>
          {orderResult && (
            <p className="text-[11px] text-emerald-500">Order {orderResult.data?.orderId} created • Est. Gateway Fee: ₹{orderResult.data?.estimatedFee} ({orderResult.disclosure})</p>
          )}
        </form>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4">
          <h4 className="font-bold text-sm mb-2">Double-Entry Trial Balance {trialBalance?.isBalanced ? '(Balanced ✓)' : ''}</h4>
          {trialBalance?.rows?.map((r: any) => (
            <div key={r.accountCode} className="flex justify-between py-1 border-b border-slate-200 dark:border-slate-800">
              <span>{r.accountCode} — {r.accountName}</span>
              <span>Dr ₹{r.debit} / Cr ₹{r.credit}</span>
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4">
          <h4 className="font-bold text-sm mb-2">Fee Transactions ({transactions.length}) & Balance Sheet</h4>
          {balanceSheet && (
            <p className="mb-2 text-emerald-500 font-semibold">Assets: ₹{balanceSheet.summary.totalAssets} • Net Surplus: ₹{balanceSheet.summary.netSurplus}</p>
          )}
          {transactions.slice(0, 6).map((t) => (
            <div key={t.id} className="flex justify-between py-1 border-b border-slate-200 dark:border-slate-800">
              <span>{t.receiptNumber} ({t.gateway || t.paymentMethod})</span>
              <span>₹{t.amount} • {t.status}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const HrPayrollPanel: React.FC = () => {
  const [staff, setStaff] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [staffForm, setStaffForm] = useState({ firstName: '', lastName: '', email: '', designation: 'Faculty', baseSalary: 45000, jurisdiction: 'IN-TN' });
  const [monthYear, setMonthYear] = useState('2026-12');

  const load = async () => {
    const [s, r, p] = await Promise.all([
      apiClient.get('/hr/staff'),
      apiClient.get('/hr/payroll-rules'),
      apiClient.get('/hr/payroll/runs').catch(() => ({ data: [] })),
    ]);
    setStaff(s.data || []);
    setRules(r.data || []);
    setRuns(p.data || []);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const addStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.post('/hr/staff', staffForm);
    setStaffForm({ firstName: '', lastName: '', email: '', designation: 'Faculty', baseSalary: 45000, jurisdiction: 'IN-TN' });
    load();
  };

  const executePayroll = async () => {
    await apiClient.post('/hr/payroll/run', { monthYear });
    load();
  };

  return (
    <div className="space-y-6 text-xs">
      <div className="grid md:grid-cols-2 gap-4">
        <form onSubmit={addStaff} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 space-y-2">
          <h3 className="font-bold text-sm">Onboard Staff / Faculty</h3>
          <div className="grid grid-cols-2 gap-2">
            <input required placeholder="First Name" value={staffForm.firstName} onChange={(e) => setStaffForm({ ...staffForm, firstName: e.target.value })} className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5" />
            <input required placeholder="Last Name" value={staffForm.lastName} onChange={(e) => setStaffForm({ ...staffForm, lastName: e.target.value })} className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5" />
            <input required type="email" placeholder="Official Email" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5" />
            <input required placeholder="Jurisdiction (e.g. IN-TN)" value={staffForm.jurisdiction} onChange={(e) => setStaffForm({ ...staffForm, jurisdiction: e.target.value })} className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5" />
          </div>
          <button type="submit" className="w-full rounded bg-emerald-600 py-1.5 font-semibold text-white">Create Staff Record</button>
        </form>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 space-y-2">
          <h3 className="font-bold text-sm">Configurable Jurisdiction Payroll Run</h3>
          <p className="text-slate-500">Uses active jurisdiction, effective date, and eligibility criteria rules ({rules.length} active).</p>
          <div className="flex gap-2">
            <input value={monthYear} onChange={(e) => setMonthYear(e.target.value)} className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5" />
            <button onClick={executePayroll} className="rounded bg-teal-600 px-4 py-1.5 font-semibold text-white">Execute Payroll</button>
          </div>
          {runs.map((r) => (
            <div key={r.id} className="p-2 rounded bg-slate-50 dark:bg-slate-950">
              {r.monthYear}: Gross ₹{r.totalGross} → Net ₹{r.totalNet} ({r.payslips?.length || 0} payslips)
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4">
        <h4 className="font-bold text-sm mb-2">Staff Directory ({staff.length})</h4>
        {staff.map((s) => (
          <div key={s.id} className="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
            <span>{s.employeeId} — <strong>{s.firstName} {s.lastName}</strong> ({s.designation})</span>
            <span>{s.jurisdiction} • Base ₹{s.baseSalary}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const CampusOperationsPanel: React.FC = () => {
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [books, setBooks] = useState<any[]>([]);
  const [rooms, setRooms] = useState<any[]>([]);
  const [inventory, setInventory] = useState<any>({ items: [], purchaseOrders: [] });
  const [safety, setSafety] = useState<any>({ clinicRecords: [], visitorPasses: [] });
  const [annForm, setAnnForm] = useState({ title: '', body: '', isPublic: true });
  const [bookForm, setBookForm] = useState({ title: '', author: '', category: 'TEXTBOOK', totalCopies: 5 });

  const load = async () => {
    const [a, v, b, h, inv, hs] = await Promise.all([
      apiClient.get('/ops/announcements'),
      apiClient.get('/ops/transport/vehicles'),
      apiClient.get('/ops/library/books'),
      apiClient.get('/ops/hostel/rooms'),
      apiClient.get('/ops/inventory'),
      apiClient.get('/ops/health-safety'),
    ]);
    setAnnouncements(a.data || []);
    setVehicles(v.data || []);
    setBooks(b.data || []);
    setRooms(h.data || []);
    setInventory(inv.data || { items: [], purchaseOrders: [] });
    setSafety(hs.data || { clinicRecords: [], visitorPasses: [] });
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const postAnn = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.post('/ops/announcements', annForm);
    setAnnForm({ title: '', body: '', isPublic: true });
    load();
  };

  const addBook = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.post('/ops/library/books', bookForm);
    setBookForm({ title: '', author: '', category: 'TEXTBOOK', totalCopies: 5 });
    load();
  };

  return (
    <div className="space-y-6 text-xs">
      <LiveCommGpsPanel />
      <div className="grid md:grid-cols-2 gap-4">
        <form onSubmit={postAnn} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 space-y-2">
          <h3 className="font-bold text-sm">Publish Communication / Public Notice</h3>
          <input required placeholder="Title" value={annForm.title} onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })} className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5" />
          <textarea required rows={2} placeholder="Message body" value={annForm.body} onChange={(e) => setAnnForm({ ...annForm, body: e.target.value })} className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5" />
          <button type="submit" className="rounded bg-emerald-600 px-4 py-1.5 font-semibold text-white">Send Announcement</button>
        </form>

        <form onSubmit={addBook} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 space-y-2">
          <h3 className="font-bold text-sm">Catalog Library Book</h3>
          <input required placeholder="Book Title" value={bookForm.title} onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })} className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5" />
          <input required placeholder="Author" value={bookForm.author} onChange={(e) => setBookForm({ ...bookForm, author: e.target.value })} className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5" />
          <button type="submit" className="rounded bg-teal-600 px-4 py-1.5 font-semibold text-white">Add Book</button>
        </form>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50"><p className="text-slate-400">Announcements</p><p className="text-lg font-bold">{announcements.length}</p></div>
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50"><p className="text-slate-400">Fleet Vehicles</p><p className="text-lg font-bold">{vehicles.length}</p></div>
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50"><p className="text-slate-400">Library Books</p><p className="text-lg font-bold">{books.length}</p></div>
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50"><p className="text-slate-400">Hostel Rooms</p><p className="text-lg font-bold">{rooms.length}</p></div>
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50"><p className="text-slate-400">Inventory Items</p><p className="text-lg font-bold">{inventory.items?.length || 0}</p></div>
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50"><p className="text-slate-400">Clinic / Visitors</p><p className="text-lg font-bold">{(safety.clinicRecords?.length || 0) + (safety.visitorPasses?.length || 0)}</p></div>
      </div>
      <V6OperationsPanels />
    </div>
  );
};
