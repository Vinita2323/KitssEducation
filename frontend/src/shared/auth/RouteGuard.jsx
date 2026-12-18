import React from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../modules/user/context/AuthContext';
export function RouteGuard({ staff = false, permission, children }) {
  const { user, loading, can } = useAuth();
  const location = useLocation();
  if (loading) return <p role="status" className="p-6 text-center text-[#667085]">Checking session…</p>;
  if (!user) return <Navigate to={staff ? '/admin/login' : '/login'} replace state={{ returnTo: location.pathname }} />;
  if ((staff && !user.roles.some(role => ['admin', 'super_admin'].includes(role))) || (permission && !can(permission))) {
    return (
      <div role="alert" className="max-w-md mx-auto my-12 p-6 bg-white border border-red-200 rounded-2xl text-center space-y-3 shadow-xs">
        <p className="text-sm font-semibold text-[#D92D20]">You do not have permission to view this page.</p>
        <Link to="/home" className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-[#0A1D3F] text-white text-xs font-bold hover:bg-[#133C8B] transition">
          Back to Home
        </Link>
      </div>
    );
  }
  return children ?? <Outlet />;
}
