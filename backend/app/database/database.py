
import json
import sqlite3

from pathlib import Path
from typing import Any


# Store the database inside the backend directory.
DATABASE_PATH = (
    Path(__file__).resolve().parents[2] / "lisca.db"
)


def get_connection():
    """Create a connection to the LISCA database."""

    connection = sqlite3.connect(
        DATABASE_PATH,
        timeout=30,
    )

    connection.row_factory = sqlite3.Row

    return connection


def initialize_database() -> None:
    """
    Create LISCA database tables if they do not exist.

    Existing documents and indexed data are preserved.
    """

    DATABASE_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    with get_connection() as connection:

        # Store project information.
        connection.execute("""
            CREATE TABLE IF NOT EXISTS projects (

                id TEXT PRIMARY KEY,

                name TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                category TEXT NOT NULL DEFAULT 'Personal',

                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
        """)

        connection.execute("""
            CREATE INDEX IF NOT EXISTS
            idx_projects_created_at
            ON projects(created_at)
        """)

        # Preserve existing extracted document storage.
        connection.execute("""
            CREATE TABLE IF NOT EXISTS project_documents (

                project_id TEXT NOT NULL,
                file_id TEXT NOT NULL,

                filename TEXT NOT NULL,
                extension TEXT NOT NULL,
                mime_type TEXT NOT NULL,

                size_bytes INTEGER NOT NULL,

                character_count INTEGER NOT NULL,
                returned_character_count INTEGER NOT NULL,
                section_count INTEGER NOT NULL,

                truncated INTEGER NOT NULL,

                extracted_text TEXT NOT NULL,
                sections_json TEXT NOT NULL,

                extracted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

                PRIMARY KEY (project_id, file_id)
            )
        """)

        connection.execute("""
            CREATE INDEX IF NOT EXISTS
            idx_project_documents_project_id
            ON project_documents(project_id)
        """)


def save_extracted_document(
    project_id: str,
    file_id: str,
    document: dict[str, Any],
    mime_type: str,
    size_bytes: int,
) -> None:
    """
    Save extracted document content in SQLite.
    """

    initialize_database()

    sections_json = json.dumps(
        document["sections"],
        ensure_ascii=False,
    )

    with get_connection() as connection:

        connection.execute("""
            INSERT INTO project_documents (

                project_id,
                file_id,
                filename,
                extension,
                mime_type,
                size_bytes,
                character_count,
                returned_character_count,
                section_count,
                truncated,
                extracted_text,
                sections_json

            )

            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)

            ON CONFLICT(project_id, file_id)
            DO UPDATE SET

                filename = excluded.filename,
                extension = excluded.extension,
                mime_type = excluded.mime_type,
                size_bytes = excluded.size_bytes,
                character_count = excluded.character_count,
                returned_character_count =
                    excluded.returned_character_count,
                section_count = excluded.section_count,
                truncated = excluded.truncated,
                extracted_text = excluded.extracted_text,
                sections_json = excluded.sections_json,
                extracted_at = CURRENT_TIMESTAMP

        """, (
            project_id,
            file_id,
            document["filename"],
            document["extension"],
            mime_type,
            size_bytes,
            document["character_count"],
            document["returned_character_count"],
            document["section_count"],
            int(document["truncated"]),
            document["text"],
            sections_json,
        ))


def create_project(
    project_id: str,
    name: str,
    description: str = "",
    category: str = "Personal",
) -> dict[str, Any]:
    """Create and return a project."""

    from datetime import datetime, timezone

    initialize_database()

    now = datetime.now(timezone.utc).isoformat()

    with get_connection() as connection:

        connection.execute("""
            INSERT INTO projects (
                id,
                name,
                description,
                category,
                created_at,
                updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?)
        """, (
            project_id,
            name,
            description,
            category,
            now,
            now,
        ))

        project = connection.execute("""
            SELECT *
            FROM projects
            WHERE id = ?
        """, (project_id,)).fetchone()

    return dict(project)


def get_project(
    project_id: str,
) -> dict[str, Any] | None:
    """Retrieve one project using its ID."""

    initialize_database()

    with get_connection() as connection:

        project = connection.execute("""
            SELECT *
            FROM projects
            WHERE id = ?
        """, (project_id,)).fetchone()

    return dict(project) if project else None


def get_all_projects() -> list[dict[str, Any]]:
    """Retrieve all saved projects."""

    initialize_database()

    with get_connection() as connection:

        projects = connection.execute("""
            SELECT *
            FROM projects
            ORDER BY created_at DESC
        """).fetchall()

    return [dict(project) for project in projects]


def update_project(
    project_id: str,
    name: str,
    description: str,
    category: str,
) -> dict[str, Any] | None:
    """Update an existing project's information."""

    from datetime import datetime, timezone

    initialize_database()

    updated_at = datetime.now(timezone.utc).isoformat()

    with get_connection() as connection:

        result = connection.execute("""
            UPDATE projects

            SET
                name = ?,
                description = ?,
                category = ?,
                updated_at = ?

            WHERE id = ?
        """, (
            name,
            description,
            category,
            updated_at,
            project_id,
        ))

        if result.rowcount == 0:
            return None

        project = connection.execute("""
            SELECT *
            FROM projects
            WHERE id = ?
        """, (project_id,)).fetchone()

    return dict(project)
