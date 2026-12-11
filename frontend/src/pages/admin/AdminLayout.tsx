import { NavLink, Outlet } from "react-router-dom";

/** The frame of every admin page: a title and a small menu (Overview · Users · Videos). */
export default function AdminLayout() {
  return (
    <main className="page wide dash admin">
      <div className="row ptitle"><h1>Admin</h1></div>
      <nav className="tabs" aria-label="Admin sections">
        <NavLink to="/admin" end>Overview</NavLink>
        <NavLink to="/admin/users">Users</NavLink>
        <NavLink to="/admin/videos">Videos</NavLink>
      </nav>
      <Outlet />
    </main>
  );
}
