
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import ProjectFiles from "../components/projects/ProjectFiles";

import {
  ArrowLeft,
  ArrowUpRight,
  BrainCircuit,
  CalendarDays,
  FolderKanban,
  Sparkles,
} from "lucide-react";

// Project data structure
interface Project {
  id: string;
  name: string;
  description: string;
  category: string;
  createdAt: string;
}

// Validate project data retrieved from localStorage
function isProject(value: unknown): value is Project {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const item = value as Record<string, unknown>;

  return (
    typeof item.id === "string" &&
    typeof item.name === "string" &&
    typeof item.description === "string" &&
    typeof item.category === "string" &&
    typeof item.createdAt === "string"
  );
}

// Main Project Workspace
export default function ProjectWorkspace() {
  const { projectId } = useParams();

  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);

  // Retrieve the selected project
  useEffect(() => {
    try {
      const savedProjects = localStorage.getItem("lisca-projects");

      if (!savedProjects) {
        setProject(null);
        return;
      }

      const parsed: unknown = JSON.parse(savedProjects);

      if (!Array.isArray(parsed)) {
        setProject(null);
        return;
      }

      const foundProject = parsed.find(
        (item): item is Project =>
          isProject(item) && item.id === projectId
      );

      setProject(foundProject ?? null);

    } catch (error) {
      console.error("Unable to load project:", error);
      setProject(null);

    } finally {
      setLoading(false);
    }
  }, [projectId]);

  // Loading state
  if (loading) {
    return (
      <div className="placeholder-page">
        <p>Loading project workspace...</p>
      </div>
    );
  }

  // Project not found state
  if (!project) {
    return (
      <div className="placeholder-page">

        <div className="placeholder-icon">
          <FolderKanban size={28} />
        </div>

        <h2>Project not found</h2>

        <p>
          This project may have been deleted or is no
          longer available in this browser.
        </p>

        <Link to="/projects" className="primary-button">
          <ArrowLeft size={16} />
          Back to projects
        </Link>

      </div>
    );
  }

  // Main workspace interface
  return (
    <div className="project-workspace-page">

      {/* Back navigation */}
      <Link to="/projects" className="workspace-back-link">
        <ArrowLeft size={16} />
        Back to projects
      </Link>

      {/* Project heading */}
      <section className="workspace-heading">

        <div className="workspace-heading-icon">
          <FolderKanban size={26} />
        </div>

        <div className="workspace-heading-content">

          <span className="eyebrow">
            PROJECT WORKSPACE
          </span>

          <h1>{project.name}</h1>

          <p>
            {project.description ||
              "No project description has been added."}
          </p>

          <div className="workspace-meta">

            <span className="project-category">
              {project.category}
            </span>

            <span>
              <CalendarDays size={14} />
              Created{" "}
              {new Date(project.createdAt).toLocaleDateString()}
            </span>

          </div>

        </div>

      </section>

      {/* Workspace overview */}
      <section className="workspace-section-heading">

        <div>
          <h2>Workspace overview</h2>

          <p>
            Everything related to this project will be
            organised here.
          </p>
        </div>

      </section>

      {/* Functional project file manager */}
      <ProjectFiles projectId={project.id} />

      {/* Project knowledge and AI assistant */}
      <section className="workspace-feature-grid">

        {/* Project knowledge */}
        <article className="workspace-feature-card">

          <div className="workspace-feature-icon violet">
            <BrainCircuit size={23} />
          </div>

          <h3>Project knowledge</h3>

          <p>
            Build a dedicated knowledge base using information
            contained in your project files.
          </p>

          <div className="workspace-feature-footer">
            <span>Knowledge management</span>
            <ArrowUpRight size={17} />
          </div>

        </article>

        {/* Project AI Assistant */}
        <Link
          to={`/projects/${project.id}/chat`}
          className="workspace-feature-card workspace-feature-link"
        >

          <div className="workspace-feature-icon green">
            <Sparkles size={23} />
          </div>

          <h3>Project AI Assistant</h3>

          <p>
            Ask questions, analyse information and generate
            insights using your project materials.
          </p>

          <div className="workspace-feature-footer">
            <span>AI-powered assistance</span>
            <ArrowUpRight size={17} />
          </div>

        </Link>

      </section>

      {/* Project information */}
      <section className="workspace-information-card">

        <h3>About this project</h3>

        <p>
          This workspace is dedicated to{" "}
          <strong>{project.name}</strong>.
          Its files, conversations and knowledge base
          will eventually be managed independently from
          your other projects.
        </p>

      </section>

    </div>
  );
}
