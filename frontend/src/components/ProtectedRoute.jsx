import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Spinner from './Spinner';

export default function ProtectedRoute({ children, ownerOnly = false }) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (ownerOnly && !user.isOwner) {
    return <Navigate to="/" replace />;
  }

  return children;
}

export function LoadingGate({ children }) {
  const { loading } = useAuth();
  if (loading) return <Spinner />;
  return children;
}
