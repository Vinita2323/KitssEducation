import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AdminPageHeader } from '../components/AdminUI';
import { AccountDirectory } from '../components/AccountDirectory';
import { useAuth } from '../../user/context/AuthContext';

const tabs = [['students', 'Students'], ['staff', 'Staff']];

export function AdminUsersPage() {
  const { can } = useAuth(), [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'staff' ? 'staff' : 'students';
  return <div className="space-y-5 text-[#0A1D3F]">
    <AdminPageHeader title="User accounts" description="Look up student accounts or check staff status; manage roles and invitations in Staff management."
      actions={can('accounts.roles.manage') && <Link to="/admin/staff" className="admin-btn admin-btn-primary">Open Staff management</Link>} />
    <div className="admin-segmented" role="group" aria-label="Account type">{tabs.map(([key, label]) => <button key={key} type="button" aria-pressed={tab === key} onClick={() => setParams(key === 'students' ? {} : { tab: key }, { replace: true })}>{label}</button>)}</div>
    {tab === 'students' && <p className="text-sm text-[#53647c]">Search student accounts, open one to see orders and enrollments, and suspend or restore access with a reason.</p>}
    {tab === 'staff' && <div className="rounded-xl border border-[#e1e7f0] bg-[#F7F8FA] p-3 flex flex-wrap items-center justify-between gap-2 text-sm text-[#53647c]">
      <span>Directory view including the Owner account. To invite staff, resend invitations, or edit permissions, use Staff management.</span>
      {can('accounts.roles.manage') && <Link to="/admin/staff" className="font-semibold underline text-[#0A1D3F]">Go to Staff management</Link>}
    </div>}
    <AccountDirectory key={tab} role={tab === 'staff' ? 'staff' : 'student'} emptyText={tab === 'staff' ? 'No staff accounts yet.' : 'No students have signed up yet.'} />
  </div>;
}
