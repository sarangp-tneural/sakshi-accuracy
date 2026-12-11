import { useEffect, useState } from "react";
import { Link, NavLink, Navigate, Route, Routes } from "react-router-dom";
import { api, getToken, setToken } from "./api";
import Login from "./pages/Login";
import Projects from "./pages/Projects";
import ProjectPage from "./pages/ProjectPage";
import Count from "./pages/Count";
import Compare from "./pages/Compare";
import Dashboard from "./pages/Dashboard";
import Storage from "./pages/Storage";
import AdminLayout from "./pages/admin/AdminLayout";
import AdminOverview from "./pages/admin/Overview";
import AdminUsers from "./pages/admin/Users";
import AdminUser from "./pages/admin/UserPage";
import AdminProject from "./pages/admin/ProjectPage";
import AdminVideos from "./pages/admin/AllVideos";
import ErrorBoundary from "./components/ErrorBoundary";
import { Spinner } from "./components/ui/bits";
import { ToastProvider } from "./components/ui/Toast";

function Guard({ children }: { children: React.ReactElement }) {
  return getToken() ? children : <Navigate to="/login" replace />;
}

export default function App() {
  const [email, setEmail] = useState("");
  const [admin, setAdmin] = useState<boolean | null>(null); // null until /auth/me answers
  const authed = !!getToken();
  useEffect(() => { if (authed) api.me().then((m) => { setEmail(m.email); setAdmin(m.is_admin); }).catch(() => setAdmin(false)); }, [authed]);
  return (
    <ToastProvider>
      <ErrorBoundary>
        {getToken() && (
          <header className="topbar">
            <nav className="topnav" aria-label="Main">
              <Link to={admin ? "/admin" : "/"} className="brand">Sakshi Verify</Link>
              {admin
                ? <NavLink to="/admin" className="toplink">Admin</NavLink>
                : <><NavLink to="/" end className="toplink">Projects</NavLink><NavLink to="/dashboard" className="toplink">Dashboard</NavLink><NavLink to="/storage" className="toplink">Storage &amp; Cleanup</NavLink></>}
            </nav>
            <div className="profile">
              {email && <span className="profile-email" title={email}>{email}</span>}
              <button className="btn sm" onClick={() => { setToken(null); location.href = "/login"; }}>Log out</button>
            </div>
          </header>
        )}
        {authed && admin === null ? <main className="page"><Spinner /></main> : admin ? (
          <Routes>
            <Route path="/admin" element={<Guard><AdminLayout /></Guard>}>
              <Route index element={<AdminOverview />} />
              <Route path="users" element={<AdminUsers />} />
              <Route path="users/:id" element={<AdminUser />} />
              <Route path="projects/:id" element={<AdminProject />} />
              <Route path="videos" element={<AdminVideos />} />
            </Route>
            <Route path="/login" element={<Login />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        ) : (
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<Guard><Projects /></Guard>} />
          <Route path="/dashboard" element={<Guard><Dashboard /></Guard>} />
          <Route path="/storage" element={<Guard><Storage /></Guard>} />
          <Route path="/projects/:pid" element={<Guard><ProjectPage tab="videos" /></Guard>} />
          <Route path="/projects/:pid/report" element={<Guard><ProjectPage tab="report" /></Guard>} />
          <Route path="/projects/:pid/settings" element={<Guard><ProjectPage tab="settings" /></Guard>} />
          <Route path="/compare" element={<Guard><Compare /></Guard>} />
          <Route path="/videos/:id" element={<Guard><Count /></Guard>} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
        )}
      </ErrorBoundary>
    </ToastProvider>
  );
}
