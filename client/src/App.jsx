import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import { RequireAuth, RequireRole } from './components/RouteGuards';
import { ADMIN_ROLES } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import { NotFoundPage, ForbiddenPage } from './pages/MiscPages';

function Placeholder({ title }) {
  return <h1 className="text-2xl font-bold">{title}</h1>;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Placeholder title="Home" />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="forbidden" element={<ForbiddenPage />} />

        <Route element={<RequireAuth />}>
          <Route path="orders" element={<Placeholder title="My orders" />} />
        </Route>

        <Route path="admin" element={<RequireRole roles={ADMIN_ROLES} />}>
          <Route index element={<Placeholder title="Admin dashboard" />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
