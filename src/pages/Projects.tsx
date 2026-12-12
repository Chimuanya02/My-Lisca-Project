
import { Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";

import {
  FolderKanban,
  Plus,
  Search,
  X,
  ArrowUpRight,
  FileText,
  CalendarDays,
  Sparkles,
} from "lucide-react";

interface Project {
  id: string;
  name: string;
  description: string;
  category: string;
  createdAt: string;
}

const STORAGE_KEY = "lisca-projects";

function loadProjects(): Project[] {
  try {
    const savedProjects = localStorage.getItem(STORAGE_KEY);

    if (!savedProjects) {
      return [];
    }

    const parsed: unknown = JSON.parse(savedProjects);

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter(
      (project): project is Project =>
        typeof project.id === "string" &&
        typeof project.name === "string" &&
        typeof project.description === "string" &&
        typeof project.category === "string" &&
        typeof project.createdAt === "string"
    );
  } catch {
    return [];
  }
}

export default function Projects() {
  const [projects, setProjects] = useState<Project[]>(
    loadProjects
  );

  const [searchTerm, setSearchTerm] = useState("");
  const [showForm, setShowForm] = useState(false);

  const [projectName, setProjectName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Personal");

  // Save projects whenever the collection changes.
  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(projects)
    );
  }, [projects]);

  // Search projects by name, description or category.
  const filteredProjects = useMemo(() => {
    const search = searchTerm.toLowerCase().trim();

    return projects.filter((project) => {
      return (
        project.name.toLowerCase().includes(search) ||
        project.description.toLowerCase().includes(search) ||
        project.category.toLowerCase().includes(search)
      );
    });
  }, [projects, searchTerm]);

  function handleCreateProject(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    const trimmedName = projectName.trim();

    if (!trimmedName) {
      return;
    }

    const newProject: Project = {
      id: crypto.randomUUID(),
      name: trimmedName,
      description: description.trim(),
      category,
      createdAt: new Date().toISOString(),
    };

    setProjects((currentProjects) => [
      newProject,
      ...currentProjects,
    ]);

    setProjectName("");
    setDescription("");
    setCategory("Personal");
    setShowForm(false);
  }

  return (
    <div className="projects-page">

      {/* Page introduction */}
      <section className="projects-heading">

        <div>
          <span className="eyebrow">
            YOUR WORKSPACE
          </span>

          <h1>Projects</h1>

          <p>
            Organise your work, documents, research and
            ideas in dedicated project workspaces.
          </p>
        </div>

        <button
          type="button"
          className="primary-button"
          onClick={() => setShowForm(true)}
        >
          <Plus size={17} />
          New project
        </button>

      </section>

      {/* Project statistics */}
      <section className="project-summary">

        <div className="project-summary-icon">
          <FolderKanban size={21} />
        </div>

        <div>
          <span>Total projects</span>
          <strong>{projects.length}</strong>
        </div>

        <div className="project-summary-divider" />

        <div className="project-summary-note">
          Your projects are saved in this browser.
        </div>

      </section>

      {/* Create project form */}
      {showForm && (
        <section className="project-form-card">

          <div className="project-form-heading">
            <div>
              <h2>Create a new project</h2>
              <p>
                Give your project a name and some basic
                information.
              </p>
            </div>

            <button
              type="button"
              className="icon-button"
              onClick={() => setShowForm(false)}
              aria-label="Close project form"
            >
              <X size={19} />
            </button>
          </div>

          <form onSubmit={handleCreateProject}>

            <div className="project-form-field">
              <label htmlFor="project-name">
                Project name
              </label>

              <input
                id="project-name"
                type="text"
                placeholder="e.g. LISCA Development"
                value={projectName}
                onChange={(event) =>
                  setProjectName(event.target.value)
                }
                required
                maxLength={80}
              />
            </div>

            <div className="project-form-field">
              <label htmlFor="project-description">
                Description
              </label>

              <textarea
                id="project-description"
                placeholder="What is this project about?"
                value={description}
                onChange={(event) =>
                  setDescription(event.target.value)
                }
                rows={3}
                maxLength={500}
              />
            </div>

            <div className="project-form-field">
              <label htmlFor="project-category">
                Category
              </label>

              <select
                id="project-category"
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value)
                }
              >
                <option value="Personal">Personal</option>
                <option value="Software Development">
                  Software Development
                </option>
                <option value="Research">Research</option>
                <option value="Education">Education</option>
                <option value="Business">Business</option>
                <option value="Content Creation">
                  Content Creation
                </option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div className="project-form-actions">

              <button
                type="button"
                className="secondary-button"
                onClick={() => setShowForm(false)}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="primary-button"
                disabled={!projectName.trim()}
              >
                <Plus size={16} />
                Create project
              </button>

            </div>

          </form>

        </section>
      )}

      {/* Search and project list heading */}
      <section className="projects-list-section">

        <div className="projects-list-heading">
          <div>
            <h2>Your projects</h2>
            <p>
              {projects.length}{" "}
              {projects.length === 1 ? "project" : "projects"}{" "}
              created
            </p>
          </div>

          <div className="project-search">
            <Search size={17} />

            <input
              type="search"
              placeholder="Search projects..."
              aria-label="Search projects"
              value={searchTerm}
              onChange={(event) =>
                setSearchTerm(event.target.value)
              }
            />
          </div>

        </div>

        {/* Project cards */}
        {filteredProjects.length > 0 ? (

          <div className="projects-grid">

            {filteredProjects.map((project) => (

              <article
                className="project-card"
                key={project.id}
              >

                <div className="project-card-top">

                  <div className="project-card-icon">
                    <FolderKanban size={21} />
                  </div>

                  <span className="project-category">
                    {project.category}
                  </span>

                </div>

                <h3>{project.name}</h3>

                <p className="project-card-description">
                  {project.description ||
                    "No description has been added."}
                </p>

                <div className="project-card-footer">

                  <span>
                    <CalendarDays size={14} />
                    {new Date(
                      project.createdAt
                    ).toLocaleDateString()}
                  </span>

                  <span>
                    <FileText size={14} />
                    No files yet
                  </span>

                </div>

                <Link
                    to={`/projects/${project.id}`}
                    className="project-card-status"
                >
                    <Sparkles size={14} />
                    Open project workspace
                    <ArrowUpRight size={15} />
                </Link>

              </article>

            ))}

          </div>

        ) : (

          <div className="projects-empty-state">

            <div className="projects-empty-icon">
              <FolderKanban size={30} />
            </div>

            <h3>
              {searchTerm
                ? "No matching projects"
                : "Your workspace is ready"}
            </h3>

            <p>
              {searchTerm
                ? "Try another search term."
                : "Create your first project to organise files, research and ideas in one place."}
            </p>

            {!searchTerm && (
              <button
                type="button"
                className="primary-button"
                onClick={() => setShowForm(true)}
              >
                <Plus size={17} />
                Create your first project
              </button>
            )}

          </div>

        )}

      </section>

    </div>
  );
}
