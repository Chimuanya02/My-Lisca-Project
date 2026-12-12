
import {
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";

import { Sparkles } from "lucide-react";

import AppLayout from "./components/layout/AppLayout";
import Dashboard from "./pages/Dashboard";
import Projects from "./pages/Projects";
import ProjectWorkspace from "./pages/ProjectWorkspace";
import ProjectChat from "./pages/ProjectChat";

const placeholderPages: Record<
  string,
  { title: string; description: string }
> = {
  "/projects": {
    title: "Project Workspaces",
    description:
      "Create projects, organise files and build dedicated knowledge bases.",
  },
  "/assistant": {
    title: "LISCA AI Assistant",
    description:
      "Your intelligent assistant for project research, content and ideas.",
  },
  "/content": {
    title: "Content Studio",
    description:
      "Write, edit, improve and manage your LinkedIn content.",
  },
  "/visuals": {
    title: "Visual Studio",
    description:
      "Create images, diagrams, infographics and LinkedIn carousels.",
  },
  "/calendar": {
    title: "Content Calendar",
    description:
      "Plan, organise and manage your publishing schedule.",
  },
  "/analytics": {
    title: "LinkedIn Analytics",
    description:
      "Understand your LinkedIn performance and audience growth.",
  },
  "/settings": {
    title: "Settings",
    description:
      "Customise your LISCA workspace and application preferences.",
  },
};

function PlaceholderPage() {
  const location = useLocation();

  const page = placeholderPages[location.pathname];

  if (!page) {
    return <Navigate to="/" replace />;
  }

  return (
    <section className="placeholder-page">
      <div className="placeholder-icon">
        <Sparkles size={28} />
      </div>

      <h2>{page.title}</h2>

      <p>{page.description}</p>

      <span>We're building this workspace.</span>
    </section>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>

        <Route index element={<Dashboard />} />

        <Route
              path="projects"
              element={<Projects />}
            />

            <Route
              path="projects/:projectId/chat"
              element={<ProjectChat />}
            />

            <Route
              path="projects/:projectId"
              element={<ProjectWorkspace />}
        />

        <Route
          path="assistant"
          element={<PlaceholderPage />}
        />

        <Route
          path="content"
          element={<PlaceholderPage />}
        />

        <Route
          path="visuals"
          element={<PlaceholderPage />}
        />

        <Route
          path="calendar"
          element={<PlaceholderPage />}
        />

        <Route
          path="analytics"
          element={<PlaceholderPage />}
        />

        <Route
          path="settings"
          element={<PlaceholderPage />}
        />

        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />

      </Route>
    </Routes>
  );
}
