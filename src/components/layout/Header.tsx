
import { useLocation } from "react-router-dom";

import {
  Search,
  Sun,
  Moon,
} from "lucide-react";

import { useTheme } from "../../contexts/ThemeContext";

const pageInformation: Record<
  string,
  { title: string; description: string }
> = {
  "/": {
    title: "Overview",
    description: "Your LinkedIn growth command centre.",
  },
  "/projects": {
    title: "Projects",
    description: "Manage your projects and knowledge workspaces.",
  },
  "/assistant": {
    title: "AI Assistant",
    description: "Chat with LISCA about your projects and ideas.",
  },
  "/content": {
    title: "Content Studio",
    description: "Create, edit and manage your LinkedIn content.",
  },
  "/visuals": {
    title: "Visual Studio",
    description: "Create visuals for your projects and content.",
  },
  "/calendar": {
    title: "Content Calendar",
    description: "Organise and plan your publishing schedule.",
  },
  "/analytics": {
    title: "LinkedIn Analytics",
    description: "Understand your content performance and growth.",
  },
  "/settings": {
    title: "Settings",
    description: "Manage your LISCA application preferences.",
  },
};

export default function Header() {
  const location = useLocation();

  const { theme, toggleTheme } = useTheme();

 const isProjectChat = /^\/projects\/[^/]+\/chat\/?$/.test(
  location.pathname
);

const isProjectWorkspace = /^\/projects\/[^/]+\/?$/.test(
  location.pathname
);

const currentPage = isProjectChat
  ? {
      title: "Project AI Assistant",
      description: "Chat with LISCA about your project documents.",
    }
  : isProjectWorkspace
    ? {
        title: "Project Workspace",
        description: "Manage your project files and knowledge.",
      }
    : pageInformation[location.pathname] ?? pageInformation["/"];

  return (
    <header className="app-header">

      {/* Page information */}
      <div className="header-page-info">
        <h2>{currentPage.title}</h2>

        <p>{currentPage.description}</p>
      </div>

      {/* Header actions */}
      <div className="header-actions">

        {/* Search */}
        <div className="header-search">
          <Search size={18} />

          <input
            type="search"
            placeholder="Search LISCA..."
            aria-label="Search LISCA"
          />

          <kbd>Ctrl K</kbd>
        </div>

        {/* Theme switcher */}
        <button
          type="button"
          className="theme-toggle"
          onClick={toggleTheme}
          aria-label={
            theme === "dark"
              ? "Switch to light mode"
              : "Switch to dark mode"
          }
          title={
            theme === "dark"
              ? "Switch to light mode"
              : "Switch to dark mode"
          }
        >
          {theme === "dark" ? (
            <Sun size={19} />
          ) : (
            <Moon size={19} />
          )}
        </button>

      </div>

    </header>
  );
}
