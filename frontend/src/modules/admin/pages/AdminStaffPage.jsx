import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { useAuth } from '../../user/context/AuthContext';
import { StaffInvitations } from '../components/StaffInvitations';
import { AccountDirectory } from '../components/AccountDirectory';
import { AdminCard, AdminPageHeader } from '../components/AdminUI';

export function AdminStaffPage() {
  const { can } = useAuth();
  const [version, setVersion] = useState(0), [target, setTarget] = useState(null);
  const invitations = useRef(null);
  const focusInvite = () => {
    invitations.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    invitations.current?.querySelector('input')?.focus();
  };
  useEffect(() => {
    if (target) { invitations.current?.scrollIntoView({ block: 'start' }); invitations.current?.querySelector('input')?.focus(); }
  }, [target]);
  return <div className="space-y-5 text-[#0A1D3F]">
    <AdminPageHeader
      title="Staff management"
      description="Manage team access, pending invitations, and job roles in one place."
      actions={can('accounts.roles.manage') && <button type="button" onClick={focusInvite} className="admin-btn admin-btn-primary"><UserPlus aria-hidden="true" size={16} />Invite staff</button>}
    />
    {can('accounts.read') ? <AdminCard title="Staff accounts" bodyClassName="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#53647c]">
        <p>Open any team member to update roles, suspend or restore access, or resend a pending invitation.</p>
        {can('audit.read') && <Link to="/admin/audit-logs?action=account_roles_changed" className="text-xs font-semibold text-[#0A1D3F] underline">View role audit logs</Link>}
      </div>
      <AccountDirectory role="admin" editRoles refreshVersion={version} onReviewInvitation={row => setTarget({ ...row })} emptyText="No staff yet. Invite someone below." />
    </AdminCard> : <p className="text-sm">Viewing staff accounts requires account-read permission.</p>}
    <div id="invite-staff-section" ref={invitations}><StaffInvitations target={target} onClearTarget={() => setTarget(null)} onChanged={() => setVersion(v => v + 1)} /></div>
  </div>;
}
