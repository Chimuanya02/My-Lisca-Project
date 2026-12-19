
import json
import sqlite3

from pathlib import Path
from typing import Any


# Store the database inside the backend directory.
DATABASE_PATH = (
    Path(__file__).resolve().parents[2] / "lisca.db"
)


# Store original uploaded files inside the backend directory.
PROJECT_FILES_DIRECTORY = (
    DATABASE_PATH.parent / "storage" / "project_files"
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

    Existing projects, documents and indexed data are preserved.
    """

    DATABASE_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    PROJECT_FILES_DIRECTORY.mkdir(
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

                # Store persistent project chat messages.
        connection.execute("""
            CREATE TABLE IF NOT EXISTS project_chat_messages (

                id TEXT PRIMARY KEY,

                project_id TEXT NOT NULL,

                role TEXT NOT NULL
                    CHECK (role IN ('user', 'assistant')),

                content TEXT NOT NULL,

                sources_json TEXT NOT NULL DEFAULT '[]',

                include_sources INTEGER NOT NULL DEFAULT 0,

                created_at TEXT NOT NULL,

                FOREIGN KEY (project_id)
                    REFERENCES projects(id)
                    ON DELETE CASCADE
            )
        """)

        connection.execute("""
            CREATE INDEX IF NOT EXISTS
            idx_project_chat_messages_project_id
            ON project_chat_messages(
                project_id,
                created_at
            )
        """)

        # Store metadata for original uploaded project files.
        connection.execute("""
            CREATE TABLE IF NOT EXISTS project_files (

                id TEXT PRIMARY KEY,

                project_id TEXT NOT NULL,

                name TEXT NOT NULL,
                relative_path TEXT NOT NULL,

                mime_type TEXT NOT NULL DEFAULT '',
                size_bytes INTEGER NOT NULL DEFAULT 0,

                last_modified INTEGER NOT NULL DEFAULT 0,

                storage_path TEXT NOT NULL,

                uploaded_at TEXT NOT NULL,

                FOREIGN KEY (project_id)
                    REFERENCES projects(id)
                    ON DELETE CASCADE
            )
        """)

        connection.execute("""
            CREATE INDEX IF NOT EXISTS
            idx_project_files_project_id
            ON project_files(project_id)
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


def save_project_file(
    file_id: str,
    project_id: str,
    name: str,
    relative_path: str,
    mime_type: str,
    size_bytes: int,
    last_modified: int,
    storage_path: str,
    uploaded_at: str,
) -> dict[str, Any]:
    """Save uploaded project file metadata."""

    initialize_database()

    with get_connection() as connection:

        connection.execute("""
            INSERT INTO project_files (
                id,
                project_id,
                name,
                relative_path,
                mime_type,
                size_bytes,
                last_modified,
                storage_path,
                uploaded_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            file_id,
            project_id,
            name,
            relative_path,
            mime_type,
            size_bytes,
            last_modified,
            storage_path,
            uploaded_at,
        ))

        result = connection.execute("""
            SELECT *
            FROM project_files
            WHERE id = ?
        """, (file_id,)).fetchone()

    return dict(result)


def get_project_files(
    project_id: str,
) -> list[dict[str, Any]]:
    """Retrieve all uploaded files belonging to a project."""

    initialize_database()

    with get_connection() as connection:

        files = connection.execute("""
            SELECT *
            FROM project_files
            WHERE project_id = ?
            ORDER BY uploaded_at DESC
        """, (project_id,)).fetchall()

    return [dict(file) for file in files]


def get_project_file(
    file_id: str,
    project_id: str,
) -> dict[str, Any] | None:
    """Retrieve one uploaded file belonging to a project."""

    initialize_database()

    with get_connection() as connection:

        file = connection.execute("""
            SELECT *
            FROM project_files
            WHERE id = ?
            AND project_id = ?
        """, (file_id, project_id)).fetchone()

    return dict(file) if file else None


def delete_project_file(
    file_id: str,
    project_id: str,
) -> dict[str, Any] | None:
    """Delete file metadata and return its storage information."""

    initialize_database()

    with get_connection() as connection:

        file = connection.execute("""
            SELECT *
            FROM project_files
            WHERE id = ?
            AND project_id = ?
        """, (file_id, project_id)).fetchone()

        if not file:
            return None

        connection.execute("""
            DELETE FROM project_files
            WHERE id = ?
            AND project_id = ?
        """, (file_id, project_id))

    return dict(file)


def save_extracted_document(
    project_id: str,
    file_id: str,
    document: dict[str, Any],
    mime_type: str,
    size_bytes: int,
) -> None:
    """Save extracted document content in SQLite."""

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

def save_chat_message(
    message_id: str,
    project_id: str,
    role: str,
    content: str,
    sources: list[dict[str, Any]] | None = None,
    include_sources: bool = False,
    created_at: str | None = None,
) -> dict[str, Any]:
    """Save one project chat message."""

    from datetime import datetime, timezone

    initialize_database()

    if role not in ("user", "assistant"):
        raise ValueError("Invalid chat message role.")

    if created_at is None:
        created_at = datetime.now(timezone.utc).isoformat()

    sources_json = json.dumps(
        sources or [],
        ensure_ascii=False,
    )

    with get_connection() as connection:

        connection.execute("""
            INSERT INTO project_chat_messages (
                id,
                project_id,
                role,
                content,
                sources_json,
                include_sources,
                created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)

            ON CONFLICT(id)
            DO NOTHING
        """, (
            message_id,
            project_id,
            role,
            content,
            sources_json,
            int(include_sources),
            created_at,
        ))

        message = connection.execute("""
            SELECT *
            FROM project_chat_messages
            WHERE id = ?
            AND project_id = ?
        """, (
            message_id,
            project_id,
        )).fetchone()

    result = dict(message)
    result["sources"] = json.loads(result.pop("sources_json"))
    result["include_sources"] = bool(result["include_sources"])

    return result


def get_project_chat_history(
    project_id: str,
) -> list[dict[str, Any]]:
    """Retrieve all messages belonging to a project's conversation."""

    initialize_database()

    with get_connection() as connection:

        messages = connection.execute("""
            SELECT *
            FROM project_chat_messages
            WHERE project_id = ?
            ORDER BY created_at ASC, rowid ASC
        """, (project_id,)).fetchall()

    history = []

    for message in messages:

        result = dict(message)

        result["sources"] = json.loads(
            result.pop("sources_json")
        )

        result["include_sources"] = bool(
            result["include_sources"]
        )

        history.append(result)

    return history


def clear_project_chat_history(
    project_id: str,
) -> int:
    """Delete all chat messages belonging to one project."""

    initialize_database()

    with get_connection() as connection:

        result = connection.execute("""
            DELETE FROM project_chat_messages
            WHERE project_id = ?
        """, (project_id,))

        return result.rowcount