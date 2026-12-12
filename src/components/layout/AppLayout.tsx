
import { Outlet } from "react-router-dom";

import Sidebar from "./Sidebar";
import Header from "./Header";

export default function AppLayout() {
  return (
    <div className="app-shell">

      {/* Main sidebar */}
      <Sidebar />

      {/* Main application area */}
      <div className="app-main">

        {/* Top navigation header */}
        <Header />

        {/* Page content */}
        <main className="app-content">
          <Outlet />
        </main>

      </div>

    </div>
  );
}
