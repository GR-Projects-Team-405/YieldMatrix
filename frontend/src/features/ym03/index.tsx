
import { Navigate, Route, Routes, useSearchParams } from 'react-router-dom';

import PublicLayout from './components/PublicLayout';

import RoleSelectionPage from './pages/RoleSelectionPage';
import FarmerAuthPage from './pages/FarmerAuthPage';
import BuyerAuthPage from './pages/BuyerAuthPage';
import DriverAuthPage from './pages/DriverAuthPage';
import ApprovalStatusPage from './pages/ApprovalStatusPage';

import './styles/ym03.css';

export default function YM03() {
  const [searchParams] = useSearchParams();
  const role = searchParams.get('role');
  const signupPath = role && ['farmer', 'buyer', 'driver'].includes(role)
    ? `/signup/${role}?${searchParams.toString()}`
    : null;
  return (
    <PublicLayout>
      <Routes>
        <Route index element={signupPath ? <Navigate to={signupPath} replace /> : <RoleSelectionPage />} />

        <Route
          path="farmer"
          element={<FarmerAuthPage />}
        />

        <Route
          path="buyer"
          element={<BuyerAuthPage />}
        />

        <Route
          path="driver"
          element={<DriverAuthPage />}
        />

        <Route
          path="status"
          element={<ApprovalStatusPage />}
        />

        <Route
          path="*"
          element={
            <div className="ym03-checkpoint">
              <h1>Page under development</h1>
              <p>
                The remaining YM-03 page will be added next.
              </p>
            </div>
          }
        />
      </Routes>
    </PublicLayout>
  );
}
