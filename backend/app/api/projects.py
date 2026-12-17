
import logging
import sqlite3

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.database.database import (
    create_project,
    get_project,
    get_all_projects,
    update_project,
)

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/projects",
    tags=["Projects"],
)


# --------------------------------------------------
# REQUEST MODELS
# --------------------------------------------------

class ProjectCreate(BaseModel):
    id: str = Field(min_length=1, max_length=100)
    name: str = Field(min_length=1, max_length=150)
    description: str = Field(default="", max_length=1000)
    category: str = Field(default="Personal", max_length=100)


class ProjectUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    description: str = Field(default="", max_length=1000)
    category: str = Field(default="Personal", max_length=100)


# --------------------------------------------------
# RESPONSE FORMAT
# --------------------------------------------------

def serialize_project(project: dict) -> dict:
    return {
        "id": project["id"],
        "name": project["name"],
        "description": project["description"],
        "category": project["category"],
        "createdAt": project["created_at"],
        "updatedAt": project["updated_at"],
    }


# --------------------------------------------------
# GET ALL PROJECTS
# --------------------------------------------------

@router.get("")
def list_projects():
    try:
        projects = get_all_projects()

        return [
            serialize_project(project)
            for project in projects
        ]

    except Exception:
        logger.exception("Failed to retrieve projects.")

        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve projects.",
        )


# --------------------------------------------------
# CREATE A PROJECT
# --------------------------------------------------

@router.post("", status_code=201)
def add_project(project: ProjectCreate):
    try:
        created_project = create_project(
            project_id=project.id,
            name=project.name.strip(),
            description=project.description.strip(),
            category=project.category.strip(),
        )

        return serialize_project(created_project)

    except sqlite3.IntegrityError:
        raise HTTPException(
            status_code=409,
            detail="A project with this ID already exists.",
        )

    except Exception:
        logger.exception("Failed to create project.")

        raise HTTPException(
            status_code=500,
            detail="Unable to create project.",
        )


# --------------------------------------------------
# GET ONE PROJECT
# --------------------------------------------------

@router.get("/{project_id}")
def retrieve_project(project_id: str):
    try:
        project = get_project(project_id)

        if project is None:
            raise HTTPException(
                status_code=404,
                detail="Project not found.",
            )

        return serialize_project(project)

    except HTTPException:
        raise

    except Exception:
        logger.exception("Failed to retrieve project.")

        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve project.",
        )


# --------------------------------------------------
# UPDATE A PROJECT
# --------------------------------------------------

@router.put("/{project_id}")
def edit_project(
    project_id: str,
    project: ProjectUpdate,
):
    try:
        updated_project = update_project(
            project_id=project_id,
            name=project.name.strip(),
            description=project.description.strip(),
            category=project.category.strip(),
        )

        if updated_project is None:
            raise HTTPException(
                status_code=404,
                detail="Project not found.",
            )

        return serialize_project(updated_project)

    except HTTPException:
        raise

    except Exception:
        logger.exception("Failed to update project.")

        raise HTTPException(
            status_code=500,
            detail="Unable to update project.",
        )
