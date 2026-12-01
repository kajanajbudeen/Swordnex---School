import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  GraduationCap,
  BookOpen,
  CreditCard,
  Users,
  Building2,
  Briefcase,
  Sparkles,
  FileCheck2,
  ShieldCheck,
  Crown,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export const Sidebar: React.FC = () => {
  const { t, user } = useApp();
  const role = user?.role || 'STAFF';

  const allItems = [
    { name: t('overview'), path: '/dashboard', icon: LayoutDashboard, roles: 'ALL' },
    { name: t('sisAdmissions'), path: '/dashboard/students', icon: GraduationCap, roles: 'ALL' },
    { name: t('academicsLms'), path: '/dashboard/academics', icon: BookOpen, roles: 'ALL' },
    {
      name: t('financeAccounting'),
      path: '/dashboard/finance',
      icon: CreditCard,
      roles: ['SUPER_ADMIN', 'INSTITUTION_ADMIN', 'TENANT_ADMIN', 'INSTITUTION_OWNER', 'ACCOUNTANT', 'PRINCIPAL', 'STUDENT', 'PARENT'],
    },
    {
      name: t('hrPayroll'),
      path: '/dashboard/hr',
      icon: Users,
      roles: ['SUPER_ADMIN', 'INSTITUTION_ADMIN', 'TENANT_ADMIN', 'HR_MANAGER', 'ACCOUNTANT', 'PRINCIPAL'],
    },
    { name: t('campusOps'), path: '/dashboard/ops', icon: Building2, roles: 'ALL' },
    { name: t('higherEdCareer'), path: '/dashboard/career', icon: Briefcase, roles: 'ALL' },
    { name: t('aiStudio'), path: '/dashboard/ai', icon: Sparkles, roles: 'ALL' },
    { name: t('complianceDocs'), path: '/dashboard/compliance', icon: FileCheck2, roles: 'ALL' },
    {
      name: t('rbacSecurity'),
      path: '/dashboard/security',
      icon: ShieldCheck,
      roles: 'ALL',
    },
    {
      name: t('superAdminHq'),
      path: '/swordnex-hq',
      icon: Crown,
      roles: ['SUPER_ADMIN'],
    },
  ];

  const visibleItems = allItems.filter((item) => item.roles === 'ALL' || item.roles.includes(role));

  return (
    <aside className="w-64 border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 flex flex-col justify-between hidden md:flex shrink-0">
      <div className="space-y-2">
        <div className="px-3 py-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Role: <span className="text-emerald-600 dark:text-emerald-400">{role}</span>
          </p>
        </div>
        <div className="space-y-1">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/dashboard'}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium transition ${
                    isActive
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-slate-200'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.name}</span>
              </NavLink>
            );
          })}
        </div>
      </div>

      <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-[11px] text-slate-500 dark:text-slate-400">
        <p className="font-semibold text-emerald-700 dark:text-emerald-400">PostgreSQL RLS Active</p>
        <p className="mt-0.5 leading-relaxed">
          Tenant isolation & least-privileged DB session enforced.
        </p>
      </div>
    </aside>
  );
};
