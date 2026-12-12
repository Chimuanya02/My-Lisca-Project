
import {
  LayoutDashboard,
  FolderKanban,
  MessageSquareText,
  PenLine,
  Image,
  CalendarDays,
  ChartNoAxesCombined,
  Settings,
  Sparkles,
  Users,
  
} from "lucide-react";

import { NavLink } from "react-router-dom";

const navigationItems = [
  {
    name: "Overview",
    path: "/",
    icon: LayoutDashboard,
  },
  {
    name: "Projects",
    path: "/projects",
    icon: FolderKanban,
  },
  {
    name: "AI Assistant",
    path: "/assistant",
    icon: MessageSquareText,
  },
  {
    name: "Content Studio",
    path: "/content",
    icon: PenLine,
  },
  {
    name: "Visual Studio",
    path: "/visuals",
    icon: Image,
  },
  {
    name: "Content Calendar",
    path: "/calendar",
    icon: CalendarDays,
  },
  {
    name: "LinkedIn Analytics",
    path: "/analytics",
    icon: ChartNoAxesCombined,
  },
];

export default function Sidebar() {
  return (
    <aside className="sidebar">

      {/* Brand section */}
      <div className="sidebar-brand">

        <div className="task-icon green">
             <Users size={19} />
        </div>

        <div>
          <h1>LISCA</h1>
          <span>LinkedIn Smart Chatbot</span>
        </div>
      </div>

      {/* Workspace label */}
      <div className="sidebar-section-label">
        WORKSPACE
      </div>

      {/* Navigation */}
      <nav className="sidebar-navigation">
        {navigationItems.map((item) => {
          const Icon = item.icon;

          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === "/"}
              className={({ isActive }) =>
                `sidebar-link ${isActive ? "active" : ""}`
              }
            >
              <Icon size={19} strokeWidth={1.8} />

              <span>{item.name}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Sidebar footer */}
      <div className="sidebar-footer">

        <div className="sidebar-ai-card">
          <Sparkles size={20} />

          <div>
            <strong>LISCA AI</strong>
            <span>Your intelligent workspace</span>
          </div>
        </div>

        <NavLink
          to="/settings"
          className={({ isActive }) =>
            `sidebar-link ${isActive ? "active" : ""}`
          }
        >
          <Settings size={19} />
          <span>Settings</span>
        </NavLink>

        <div className="sidebar-profile">
          <div className="profile-avatar">L</div>

          <div>
            <strong>Personal Workspace</strong>
            <span>Free Plan</span>
          </div>
        </div>

      </div>

    </aside>
  );
}
