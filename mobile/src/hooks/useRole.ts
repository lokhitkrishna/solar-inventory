import { useAuth } from '../context/AuthContext';
import { Role } from '../types/auth';

export function useRole() {
  const { user } = useAuth();
  const role = user?.role ?? null;

  return {
    role,
    isAdmin: role === 'ADMIN',
    isVisitor: role === 'VISITOR',
    isViewer: role === 'VIEWER',
    hasRole: (allowedRoles: Role[]) => (role ? allowedRoles.includes(role) : false),
  };
}
