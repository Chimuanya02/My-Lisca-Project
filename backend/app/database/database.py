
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
    """Create the document storage table if it does not exist."""

    DATABASE_PATH.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    with get_connection() as connection:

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

    The project ID and file ID identify the document
    within its respective project.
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
