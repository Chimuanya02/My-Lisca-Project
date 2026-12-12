
import json
import logging

import httpx

from fastapi import APIRouter, HTTPException

from app.agents.embedding_client import (
    EMBEDDING_MODEL,
    generate_embeddings,
)

from app.database.database import get_connection

from app.knowledge_base.chunking import (
    build_document_chunks,
)

from app.knowledge_base.vector_store import (
    replace_document_chunks,
)


logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/projects",
    tags=["Semantic Document Indexing"],
)


@router.post(
    "/{project_id}/documents/{file_id}/index"
)
async def index_project_document(
    project_id: str,
    file_id: str,
):
    """
    Retrieve an extracted document, create chunks,
    generate embeddings and save its semantic index.
    """

    project_id = project_id.strip()
    file_id = file_id.strip()

    if (
        not project_id
        or len(project_id) > 128
        or not file_id
        or len(file_id) > 128
    ):
        raise HTTPException(
            status_code=400,
            detail="Invalid project ID or file ID.",
        )

    try:
        # Step 1: Find the previously extracted document.
        with get_connection() as connection:

            document = connection.execute(
                """
                SELECT
                    project_id,
                    file_id,
                    filename,
                    sections_json

                FROM project_documents

                WHERE project_id = ?
                  AND file_id = ?
                """,
                (project_id, file_id),
            ).fetchone()

        if document is None:
            raise HTTPException(
                status_code=404,
                detail=(
                    "This document has not been extracted "
                    "and saved in the selected project."
                ),
            )

        # Step 2: Recover its extracted sections.
        try:
            sections = json.loads(
                document["sections_json"]
            )

        except (json.JSONDecodeError, TypeError) as error:
            raise HTTPException(
                status_code=422,
                detail="The saved document sections are invalid.",
            ) from error

        if not isinstance(sections, list):
            raise HTTPException(
                status_code=422,
                detail="The document does not contain valid sections.",
            )

        # Step 3: Divide the document into smaller passages.
        chunks = build_document_chunks(
            sections,
            chunk_size=1000,
            overlap=150,
        )

        if not chunks:
            raise HTTPException(
                status_code=422,
                detail="No readable text was found in this document.",
            )

        # Step 4: Generate document embeddings using Nomic.
        embeddings = await generate_embeddings(
            texts=[
                chunk["text"]
                for chunk in chunks
            ],
            task="document",
            batch_size=16,
        )

        # Step 5: Store chunks and embeddings in SQLite.
        replace_document_chunks(
            project_id=project_id,
            file_id=file_id,
            filename=document["filename"],
            chunks=chunks,
            embeddings=embeddings,
            embedding_model=EMBEDDING_MODEL,
        )

        return {
            "status": "success",
            "message": (
                "Document successfully indexed for semantic search."
            ),
            "project_id": project_id,
            "file_id": file_id,
            "filename": document["filename"],
            "chunks_indexed": len(chunks),
            "embedding_model": EMBEDDING_MODEL,
            "embedding_dimensions": len(embeddings[0]),
        }

    except HTTPException:
        raise

    except httpx.ConnectError as error:
        logger.exception(
            "Unable to connect to Ollama embedding service."
        )

        raise HTTPException(
            status_code=503,
            detail=(
                "LISCA cannot connect to Ollama. "
                "Make sure Ollama is running and the "
                "nomic-embed-text model is installed."
            ),
        ) from error

    except httpx.TimeoutException as error:
        logger.exception(
            "Document embedding timed out."
        )

        raise HTTPException(
            status_code=504,
            detail=(
                "Embedding generation took too long. "
                "Try indexing the document again."
            ),
        ) from error

    except httpx.HTTPStatusError as error:
        logger.exception(
            "Ollama embedding request failed."
        )

        raise HTTPException(
            status_code=502,
            detail=(
                "Ollama returned an embedding error. "
                "Check that nomic-embed-text is installed."
            ),
        ) from error

    except Exception as error:
        logger.exception(
            "Document indexing failed."
        )

        raise HTTPException(
            status_code=500,
            detail="LISCA could not index this document.",
        ) from error
