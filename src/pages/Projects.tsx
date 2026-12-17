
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
  updatedAt?: string;
}

const API_URL = "http://127.0.0.1:8000/api/projects";
const STORAGE_KEY = "lisca-projects";

// Read old browser projects for migration.
// This does not delete or modify the original data.
function loadLegacyProjects(): Project[] {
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

// Read an API error message.
async function getErrorMessage(response: Response) {
  try {
    const data = await response.json();
    return data.detail || "Something went wrong.";
  } catch {
    return "Something went wrong.";
  }
}

// Retrieve projects from the backend.
async function fetchProjects(): Promise<Project[]> {
  const response = await fetch(API_URL);

  if (!response.ok) {
    throw new Error(await getErrorMessage(response));
  }

  return response.json();
}

// Migrate old browser projects into SQLite.
async function migrateLegacyProjects(
  serverProjects: Project[]
): Promise<Project[]> {
  const legacyProjects = loadLegacyProjects();

  const existingIds = new Set(
    serverProjects.map((project) => project.id)
  );

  for (const project of legacyProjects) {
    if (existingIds.has(project.id)) {
      continue;
    }

    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        id: project.id,
        name: project.name,
        description: project.description,
        category: project.category,
      }),
    });

    // A duplicate means another request already migrated it.
    if (!response.ok && response.status !== 409) {
      throw new Error(
        `Could not migrate "${project.name}": ${
          await getErrorMessage(response)
        }`
      );
    }

    existingIds.add(project.id);
  }

  // Return the latest database records after migration.
  return fetchProjects();
}

export default function Projects() {
  const [projects, setProjects] = useState<Project[]>([]);

  const [searchTerm, setSearchTerm] = useState("");
  const [showForm, setShowForm] = useState(false);

  const [projectName, setProjectName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Personal");

  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // Load projects and migrate old browser data.
  useEffect(() => {
    let cancelled = false;

    async function initialiseProjects() {
      try {
        setIsLoading(true);
        setErrorMessage("");

        const serverProjects = await fetchProjects();

        if (cancelled) return;

        setProjects(serverProjects);

        const migratedProjects =
          await migrateLegacyProjects(serverProjects);

        if (cancelled) return;

        setProjects(migratedProjects);

        if (loadLegacyProjects().length > 0) {
          setSuccessMessage(
            "Your previous browser projects have been synchronised with LISCA."
          );
        }
      } catch (error) {
        if (cancelled) return;

        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Unable to load projects."
        );
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    initialiseProjects();

    return () => {
      cancelled = true;
    };
  }, []);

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

  // Create a project in the backend database.
  async function handleCreateProject(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    const trimmedName = projectName.trim();

    if (!trimmedName || isCreating) {
      return;
    }

    try {
      setIsCreating(true);
      setErrorMessage("");
      setSuccessMessage("");

      const newProject = {
        id: crypto.randomUUID(),
        name: trimmedName,
        description: description.trim(),
        category,
      };

      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(newProject),
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      const savedProject: Project = await response.json();

      setProjects((currentProjects) => [
        savedProject,
        ...currentProjects,
      ]);

      setProjectName("");
      setDescription("");
      setCategory("Personal");
      setShowForm(false);

      setSuccessMessage("Project created successfully.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to create project."
      );
    } finally {
      setIsCreating(false);
    }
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
          onClick={() => {
            setErrorMessage("");
            setSuccessMessage("");
            setShowForm(true);
          }}
        >
          <Plus size={17} />
          New project
        </button>

      </section>

      {/* Notifications */}
      {errorMessage && (
        <div role="alert" className="project-error-message">
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div role="status" className="project-success-message">
          {successMessage}
        </div>
      )}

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
          Your projects are synchronised with the LISCA database.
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
                disabled={!projectName.trim() || isCreating}
              >
                <Plus size={16} />
                {isCreating ? "Creating..." : "Create project"}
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

        {/* Loading state */}
        {isLoading ? (

          <div className="projects-empty-state">
            <div className="projects-empty-icon">
              <FolderKanban size={30} />
            </div>

            <h3>Loading your projects...</h3>

            <p>
              Connecting to your LISCA database.
            </p>
          </div>

        ) : (

          <>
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
          </>

        )}

      </section>

    </div>
  );
}
