import AdminGuard from '../../../src/admin/AdminGuard';
import AdminHomebuyerPortal from '../../../src/admin/homebuyer/AdminHomebuyerPortal';

export default function AdminHomebuyerPortalPage() {
  return (
    <AdminGuard moduleId="homebuyer-portal">
      <AdminHomebuyerPortal />
    </AdminGuard>
  );
}
