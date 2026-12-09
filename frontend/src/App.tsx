import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import WorkspaceLayout from './layouts/WorkspaceLayout';
import LoginPage from './features/auth/LoginPage';
const YM01 = lazy(() => import('./features/ym01'));
const YM02 = lazy(() => import('./features/ym02'));
const YM03 = lazy(() => import('./features/ym03'));
const YM04 = lazy(() => import('./features/ym04'));
const YM05 = lazy(() => import('./features/ym05'));
const YM06 = lazy(() => import('./features/ym06'));
const YM07 = lazy(() => import('./features/ym07'));
const YM08 = lazy(() => import('./features/ym08'));
const YM09 = lazy(() => import('./features/ym09'));
const YM10 = lazy(() => import('./features/ym10'));
const YM11 = lazy(() => import('./features/ym11'));
const YM12 = lazy(() => import('./features/ym12'));
const YM13 = lazy(() => import('./features/ym13'));
const YM14 = lazy(() => import('./features/ym14'));
const YM15 = lazy(() => import('./features/ym15'));
const YM16 = lazy(() => import('./features/ym16'));
const YM17 = lazy(() => import('./features/ym17'));
const YM18 = lazy(() => import('./features/ym18'));
const YM19 = lazy(() => import('./features/ym19'));
const YM20 = lazy(() => import('./features/ym20'));
const YM21 = lazy(() => import('./features/ym21'));
const YM22 = lazy(() => import('./features/ym22'));
const YM23 = lazy(() => import('./features/ym23'));
const YM24 = lazy(() => import('./features/ym24'));
const YM25 = lazy(() => import('./features/ym25'));
const YM26 = lazy(() => import('./features/ym26'));
const YM27 = lazy(() => import('./features/ym27'));
const YM28 = lazy(() => import('./features/ym28'));
const YM29 = lazy(() => import('./features/ym29'));
const YM30 = lazy(() => import('./features/ym30'));
const YM31 = lazy(() => import('./features/ym31'));
const YM32 = lazy(() => import('./features/ym32'));
// Route ownership follows the UI assignment. Each wildcard delegates subpages to its module.
export default function App() {
  return <Suspense fallback={<main role="status">Loading page…</main>}><Routes>
    <Route path="/" element={<YM01 />} />
    <Route path="/catalogue/*" element={<YM01 />} />
    <Route path="/roles/*" element={<YM01 />} />
    <Route path="/account/*" element={<YM02 />} />
    <Route path="/signup/*" element={<YM03 />} />
    <Route path="/login" element={<LoginPage />} />
    <Route element={<ProtectedRoute role="farmer" />}>
      <Route path="/farmer" element={<WorkspaceLayout />}>
        <Route index element={<Navigate to="overview" replace />} />
        <Route path="overview/*" element={<YM06 />} />
        <Route path="farms/*" element={<YM07 />} />
        <Route path="produce/*" element={<YM09 />} />
        <Route path="harvest-calendar/*" element={<YM08 />} />
        <Route path="buyer-requests/*" element={<YM10 />} />
        <Route path="allocations/*" element={<YM17 />} />
        <Route path="reservations/*" element={<YM16 />} />
        <Route path="wallet/*" element={<YM27 />} />
        <Route path="market-insights/*" element={<YM29 />} />
        <Route path="offers/*" element={<YM10 />} />
        <Route path="commitments/*" element={<YM14 />} />
        <Route path="records/*" element={<YM20 />} />
        <Route path="trace/*" element={<YM25 />} />
        <Route path="notifications/*" element={<YM05 />} />
        <Route path="help/*" element={<YM31 />} />
        <Route path="profile/*" element={<YM32 />} />
        <Route path="*" element={<Navigate to="overview" replace />} />
      </Route>
    </Route>
    <Route element={<ProtectedRoute role="buyer" />}>
      <Route path="/buyer" element={<WorkspaceLayout />}>
        <Route index element={<Navigate to="overview" replace />} />
        <Route path="overview/*" element={<YM11 />} />
        <Route path="marketplace/*" element={<YM11 />} />
        <Route path="bulk-matching/*" element={<YM15 />} />
        <Route path="demands/*" element={<YM13 />} />
        <Route path="orders/*" element={<YM18 />} />
        <Route path="commitments/*" element={<YM14 />} />
        <Route path="wallet/*" element={<YM28 />} />
        <Route path="market-insights/*" element={<YM29 />} />
        <Route path="produce/*" element={<YM12 />} />
        <Route path="suppliers/*" element={<YM12 />} />
        <Route path="offers/*" element={<YM14 />} />
        <Route path="reservations/*" element={<YM16 />} />
        <Route path="acceptance/*" element={<YM19 />} />
        <Route path="disputes/*" element={<YM19 />} />
        <Route path="records/*" element={<YM20 />} />
        <Route path="trace/*" element={<YM25 />} />
        <Route path="notifications/*" element={<YM05 />} />
        <Route path="help/*" element={<YM31 />} />
        <Route path="profile/*" element={<YM32 />} />
        <Route path="*" element={<Navigate to="overview" replace />} />
      </Route>
    </Route>
    <Route element={<ProtectedRoute role="driver" />}>
      <Route path="/driver" element={<WorkspaceLayout />}>
        <Route index element={<Navigate to="overview" replace />} />
        <Route path="overview/*" element={<YM21 />} />
        <Route path="trips/*" element={<YM22 />} />
        <Route path="pickups/*" element={<YM23 />} />
        <Route path="vehicle/*" element={<YM21 />} />
        <Route path="history/*" element={<YM24 />} />
        <Route path="incidents/*" element={<YM24 />} />
        <Route path="trace/*" element={<YM25 />} />
        <Route path="handover/*" element={<YM24 />} />
        <Route path="notifications/*" element={<YM05 />} />
        <Route path="help/*" element={<YM31 />} />
        <Route path="profile/*" element={<YM32 />} />
        <Route path="*" element={<Navigate to="overview" replace />} />
      </Route>
    </Route>
    <Route element={<ProtectedRoute role="admin" />}>
      <Route path="/admin" element={<WorkspaceLayout />}>
        <Route index element={<Navigate to="overview" replace />} />
        <Route path="overview/*" element={<YM30 />} />
        <Route path="people/*" element={<YM30 />} />
        <Route path="orders/*" element={<YM26 />} />
        <Route path="dispatch/*" element={<YM26 />} />
        <Route path="reconciliation/*" element={<YM28 />} />
        <Route path="market-data/*" element={<YM29 />} />
        <Route path="reference-data/*" element={<YM04 />} />
        <Route path="audit-trail/*" element={<YM04 />} />
        <Route path="incidents/*" element={<YM26 />} />
        <Route path="disputes/*" element={<YM26 />} />
        <Route path="notifications/*" element={<YM05 />} />
        <Route path="help/*" element={<YM31 />} />
        <Route path="profile/*" element={<YM32 />} />
        <Route path="*" element={<Navigate to="overview" replace />} />
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/login" replace />} />
  </Routes></Suspense>;
}
