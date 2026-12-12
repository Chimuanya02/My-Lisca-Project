
import logging

import httpx

from fastapi import APIRouter, HTTPException, Query

from app.agents.embedding_client import EMBEDDING_MODEL

from app.knowledge_base.semantic_retrieval import (
    search_project_semantically,
)


logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/projects",
    tags=["Semantic Knowledge Search"],
)


@router.get("/{project_id}/knowledge/semantic-search")
async def semantic_search(
    project_id: str,
    q: str = Query(
        ...,
        min_length=2,
        max_length=500,
        description="Describe the information you want to find.",
    ),
    limit: int = Query(
        5,
        ge=1,
        le=20,
        description="Maximum number of matching passages.",
    ),
):
    """
    Search indexed project documents by semantic similarity.
    """

    project_id = project_id.strip()
    query = q.strip()

    if not project_id or len(project_id) > 128:
        raise HTTPException(
            status_code=400,
            detail="Invalid project ID.",
        )

    if len(query) < 2:
        raise HTTPException(
            status_code=400,
            detail="Enter at least two characters to search.",
        )

    try:
        results = await search_project_semantically(
            project_id=project_id,
            query=query,
            limit=limit,
        )

        return {
            "status": "success",
            "project_id": project_id,
            "query": query,
            "result_count": len(results),
            "embedding_model": EMBEDDING_MODEL,
            "results": results,
            "message": (
                "Semantic search completed."
                if results
                else (
                    "No indexed document passages were found "
                    "for this project. Check that its documents "
                    "have been successfully indexed."
                )
            ),
        }

    except httpx.ConnectError as error:
        logger.exception(
            "Could not connect to Ollama embedding service."
        )

        raise HTTPException(
            status_code=503,
            detail="Cannot connect to Ollama. Make sure it is running.",
        ) from error

    except httpx.TimeoutException as error:
        logger.exception(
            "Semantic search embedding timed out."
        )

        raise HTTPException(
            status_code=504,
            detail="Embedding generation timed out.",
        ) from error

    except httpx.HTTPStatusError as error:
        logger.exception(
            "Ollama returned an embedding error."
        )

        raise HTTPException(
            status_code=502,
            detail="Ollama could not generate the search embedding.",
        ) from error

    except Exception as error:
        logger.exception(
            "Semantic search failed."
        )

        raise HTTPException(
            status_code=500,
            detail="LISCA could not complete semantic search.",
        ) from error
