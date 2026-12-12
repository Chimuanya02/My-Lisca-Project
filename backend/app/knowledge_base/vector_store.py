
import json
from typing import Any

from app.database.database import get_connection


def initialize_vector_store() -> None:
    """
    Create the SQLite table used to store document chunks
    and their numerical embeddings.
    """

    with get_connection() as connection:

        connection.execute("""
            CREATE TABLE IF NOT EXISTS document_chunks (

                project_id TEXT NOT NULL,
                file_id TEXT NOT NULL,
                chunk_index INTEGER NOT NULL,

                filename TEXT NOT NULL,
                location TEXT NOT NULL,
                chunk_text TEXT NOT NULL,

                embedding_json TEXT NOT NULL,
                embedding_model TEXT NOT NULL,
                embedding_dimensions INTEGER NOT NULL,

                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

                PRIMARY KEY (
                    project_id,
                    file_id,
                    chunk_index
                )
            )
        """)

        connection.execute("""
            CREATE INDEX IF NOT EXISTS
            idx_document_chunks_project
            ON document_chunks(project_id)
        """)

        connection.execute("""
            CREATE INDEX IF NOT EXISTS
            idx_document_chunks_file
            ON document_chunks(project_id, file_id)
        """)


def replace_document_chunks(
    project_id: str,
    file_id: str,
    filename: str,
    chunks: list[dict[str, Any]],
    embeddings: list[list[float]],
    embedding_model: str,
) -> None:
    """
    Replace the stored chunks for one document.

    Existing chunks are only replaced after new embeddings
    have been generated successfully.
    """

    if len(chunks) != len(embeddings):
        raise ValueError(
            "The number of chunks and embeddings must match."
        )

    if not chunks:
        raise ValueError(
            "There are no document chunks to store."
        )

    dimensions = len(embeddings[0])

    if dimensions == 0:
        raise ValueError(
            "Embedding vectors cannot be empty."
        )

    records = []

    for chunk, embedding in zip(chunks, embeddings):

        if len(embedding) != dimensions:
            raise ValueError(
                "Embedding dimensions are inconsistent."
            )

        records.append((
            project_id,
            file_id,
            chunk["chunk_index"],
            filename,
            chunk["location"],
            chunk["text"],
            json.dumps(embedding),
            embedding_model,
            dimensions,
        ))

    initialize_vector_store()

    with get_connection() as connection:

        # Remove old chunks only when replacement data
        # has already been prepared successfully.
        connection.execute(
            """
            DELETE FROM document_chunks
            WHERE project_id = ?
              AND file_id = ?
            """,
            (project_id, file_id),
        )

        connection.executemany("""
            INSERT INTO document_chunks (

                project_id,
                file_id,
                chunk_index,
                filename,
                location,
                chunk_text,
                embedding_json,
                embedding_model,
                embedding_dimensions

            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, records)


def get_project_chunks(
    project_id: str,
    embedding_model: str,
) -> list[dict[str, Any]]:
    """
    Retrieve indexed chunks belonging to one project.

    Chunks generated using another embedding model are
    excluded to avoid incompatible vector comparisons.
    """

    initialize_vector_store()

    with get_connection() as connection:

        rows = connection.execute(
            """
            SELECT
                project_id,
                file_id,
                chunk_index,
                filename,
                location,
                chunk_text,
                embedding_json,
                embedding_model,
                embedding_dimensions

            FROM document_chunks

            WHERE project_id = ?
              AND embedding_model = ?

            ORDER BY filename, chunk_index
            """,
            (project_id, embedding_model),
        ).fetchall()

    results = []

    for row in rows:

        try:
            embedding = json.loads(
                row["embedding_json"]
            )

        except (json.JSONDecodeError, TypeError):
            continue

        results.append({
            "project_id": row["project_id"],
            "file_id": row["file_id"],
            "chunk_index": row["chunk_index"],
            "filename": row["filename"],
            "location": row["location"],
            "text": row["chunk_text"],
            "embedding": embedding,
            "embedding_model": row["embedding_model"],
            "embedding_dimensions": row["embedding_dimensions"],
        })

    return results
