
import logging

from fastapi import APIRouter, HTTPException, Query

from app.knowledge_base.retrieval import (
    search_project_knowledge,
)


logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/projects",
    tags=["Project Knowledge"],
)


@router.get("/{project_id}/knowledge/search")
def search_knowledge(
    project_id: str,
    q: str = Query(
        ...,
        min_length=2,
        max_length=500,
        description="The words or phrase to search for.",
    ),
    limit: int = Query(
        10,
        ge=1,
        le=20,
        description="Maximum number of matching passages.",
    ),
):
    """
    Search extracted documents belonging to one project.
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
        results = search_project_knowledge(
            project_id=project_id,
            query=query,
            limit=limit,
        )

        return {
            "status": "success",
            "project_id": project_id,
            "query": query,
            "result_count": len(results),
            "results": results,
        }

    except Exception as error:
        logger.exception(
            "Project knowledge search failed."
        )

        raise HTTPException(
            status_code=500,
            detail="LISCA could not complete the knowledge search.",
        ) from error
