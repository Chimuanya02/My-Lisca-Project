
import logging
import uuid
import os
import shutil

from datetime import datetime, timezone
from pathlib import Path

from fastapi import (
    APIRouter,
    File,
    Form,
    HTTPException,
    UploadFile,
)
from fastapi.responses import FileResponse

from app.database.database import (
    PROJECT_FILES_DIRECTORY,
    save_project_file,
    get_project_files,
    get_project_file,
    get_project,
    save_extracted_document,
    get_connection,
)

from app.knowledge_base.vector_store import (
    initialize_vector_store,
)

from app.document_processing.extractors import (
    extract_document,
)


logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/projects",
    tags=["Project Documents"],
)

MAX_UPLOAD_SIZE = 50 * 1024 * 1024
CHUNK_SIZE = 1024 * 1024

SUPPORTED_EXTENSIONS = {
    ".pdf",
    ".docx",
    ".pptx",
    ".xlsx",
    ".xls",
    ".csv",
    ".txt",
    ".md",
    ".py",
    ".js",
    ".jsx",
    ".ts",
    ".tsx",
    ".html",
    ".css",
    ".java",
    ".cpp",
    ".c",
    ".h",
    ".json",
    ".xml",
    ".yaml",
    ".yml",
}


def get_safe_filename(filename: str) -> str:
    """Remove directory information from an uploaded filename."""

    return Path(
        filename.replace("\\", "/")
    ).name.strip()


def serialize_project_file(file_data: dict) -> dict:
    """Return file metadata without exposing the server storage path."""

    return {
        "id": file_data["id"],
        "project_id": file_data["project_id"],
        "name": file_data["name"],
        "relative_path": file_data["relative_path"],
        "mime_type": file_data["mime_type"],
        "size_bytes": file_data["size_bytes"],
        "last_modified": file_data["last_modified"],
        "uploaded_at": file_data["uploaded_at"],
    }


def resolve_storage_path(storage_path: str) -> Path:
    """Resolve a stored file path safely inside the storage directory."""

    storage_root = PROJECT_FILES_DIRECTORY.resolve()
    file_path = (storage_root / storage_path).resolve()

    if not file_path.is_relative_to(storage_root):
        raise HTTPException(
            status_code=400,
            detail="Invalid file storage path.",
        )

    return file_path


@router.post("/{project_id}/files")
async def upload_project_file(
    project_id: str,
    file: UploadFile = File(...),
    relative_path: str = Form(""),
    last_modified: int = Form(0),
):
    """Save an original uploaded file to persistent backend storage."""

    project_id = project_id.strip()

    if not project_id or len(project_id) > 128:
        raise HTTPException(
            status_code=400,
            detail="Invalid project ID.",
        )

    project = get_project(project_id)

    if not project:
        raise HTTPException(
            status_code=404,
            detail="Project not found.",
        )

    filename = get_safe_filename(file.filename or "")

    if not filename:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file has no valid filename.",
        )

    if last_modified < 0:
        raise HTTPException(
            status_code=400,
            detail="Invalid file modification date.",
        )

    file_id = str(uuid.uuid4())

    # Never use a user-supplied path to determine where files are saved.
    file_directory = PROJECT_FILES_DIRECTORY / file_id
    file_directory.mkdir(
        parents=True,
        exist_ok=False,
    )

    destination = file_directory / filename

    size_bytes = 0

    try:
        with destination.open("wb") as destination_file:

            while True:
                chunk = await file.read(CHUNK_SIZE)

                if not chunk:
                    break

                size_bytes += len(chunk)

                if size_bytes > MAX_UPLOAD_SIZE:
                    raise HTTPException(
                        status_code=413,
                        detail="The file exceeds the 50 MB upload limit.",
                    )

                destination_file.write(chunk)

        if size_bytes == 0:
            raise HTTPException(
                status_code=400,
                detail="The uploaded file is empty.",
            )

        mime_type = (
            file.content_type
            or "application/octet-stream"
        )

        stored_path = f"{file_id}/{filename}"

        uploaded_at = datetime.now(
            timezone.utc
        ).isoformat()

        file_data = save_project_file(
            file_id=file_id,
            project_id=project_id,
            name=filename,
            relative_path=relative_path,
            mime_type=mime_type,
            size_bytes=size_bytes,
            last_modified=last_modified,
            storage_path=stored_path,
            uploaded_at=uploaded_at,
        )

        return {
            "status": "success",
            "message": "File uploaded successfully.",
            "file": serialize_project_file(file_data),
        }

    except HTTPException:
        if file_directory.exists():
            import shutil
            shutil.rmtree(file_directory, ignore_errors=True)

        raise

    except Exception as error:
        if file_directory.exists():
            import shutil
            shutil.rmtree(file_directory, ignore_errors=True)

        logger.exception("Project file upload failed.")

        raise HTTPException(
            status_code=500,
            detail="LISCA could not save the uploaded file.",
        ) from error

    finally:
        await file.close()


@router.get("/{project_id}/files")
def list_project_files(project_id: str):
    """Retrieve all original files belonging to a project."""

    project = get_project(project_id)

    if not project:
        raise HTTPException(
            status_code=404,
            detail="Project not found.",
        )

    files = get_project_files(project_id)

    return {
        "status": "success",
        "project_id": project_id,
        "files": [
            serialize_project_file(file_data)
            for file_data in files
        ],
    }


@router.get("/{project_id}/files/{file_id}/download")
def download_project_file(
    project_id: str,
    file_id: str,
):
    """Download an original project file from backend storage."""

    file_data = get_project_file(
        file_id=file_id,
        project_id=project_id,
    )

    if not file_data:
        raise HTTPException(
            status_code=404,
            detail="File not found in this project.",
        )

    file_path = resolve_storage_path(
        file_data["storage_path"]
    )

    if not file_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="The original file is missing from storage.",
        )

    return FileResponse(
        path=file_path,
        filename=file_data["name"],
        media_type=(
            file_data["mime_type"]
            or "application/octet-stream"
        ),
    )



@router.delete("/{project_id}/files/{file_id}")
def delete_project_file_endpoint(
    project_id: str,
    file_id: str,
):
    """
    Delete an original project file and all associated
    extracted document and semantic indexing data.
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

    # Confirm that this file belongs to this project.
    file_data = get_project_file(
        file_id=file_id,
        project_id=project_id,
    )

    if not file_data:
        raise HTTPException(
            status_code=404,
            detail="File not found in this project.",
        )

    file_path = resolve_storage_path(
        file_data["storage_path"]
    )

    # Prepare the vector-store table before cleanup.
    initialize_vector_store()

    # Temporarily move the original file so it can be
    # restored if the database transaction fails.
    temporary_path = None

    try:
        if file_path.exists():

            if not file_path.is_file():
                raise HTTPException(
                    status_code=400,
                    detail="The stored file path is not a valid file.",
                )

            temporary_path = (
                file_path.parent
                / f".deleting-{uuid.uuid4().hex}"
            )

            os.replace(
                file_path,
                temporary_path,
            )

        # Delete all related database records together.
        with get_connection() as connection:

            connection.execute(
                """
                DELETE FROM document_chunks
                WHERE project_id = ?
                  AND file_id = ?
                """,
                (project_id, file_id),
            )

            connection.execute(
                """
                DELETE FROM project_documents
                WHERE project_id = ?
                  AND file_id = ?
                """,
                (project_id, file_id),
            )

            connection.execute(
                """
                DELETE FROM project_files
                WHERE project_id = ?
                  AND id = ?
                """,
                (project_id, file_id),
            )

        # The database transaction succeeded.
        # Permanently remove the temporary original file.
        if temporary_path and temporary_path.exists():
            temporary_path.unlink()

        # Remove the now-empty file directory.
        file_directory = file_path.parent

        if file_directory.exists():
            try:
                file_directory.rmdir()
            except OSError:
                logger.warning(
                    "Could not remove empty file directory: %s",
                    file_directory,
                )

        return {
            "status": "success",
            "message": (
                "File and associated document data "
                "deleted successfully."
            ),
            "project_id": project_id,
            "file_id": file_id,
            "deleted": {
                "original_file": True,
                "file_metadata": True,
                "extracted_document": True,
                "semantic_chunks": True,
            },
        }

    except HTTPException:
        if (
            temporary_path
            and temporary_path.exists()
            and not file_path.exists()
        ):
            os.replace(
                temporary_path,
                file_path,
            )

        raise

    except Exception as error:

        # Restore the original file if database cleanup fails.
        if (
            temporary_path
            and temporary_path.exists()
            and not file_path.exists()
        ):
            try:
                os.replace(
                    temporary_path,
                    file_path,
                )
            except OSError:
                logger.exception(
                    "Could not restore the original file after deletion failed."
                )

        logger.exception(
            "Project file deletion failed."
        )

        raise HTTPException(
            status_code=500,
            detail=(
                "LISCA could not completely delete "
                "the project file."
            ),
        ) from error


@router.post("/{project_id}/documents/extract")
async def extract_project_document(
    project_id: str,
    file_id: str = Form(...),
    file: UploadFile = File(...),
):
    """
    Receive a project document, extract its contents,
    and save the extracted information in SQLite.
    """

    project_id = project_id.strip()
    file_id = file_id.strip()

    filename = get_safe_filename(file.filename or "")

    if not project_id or len(project_id) > 128:
        raise HTTPException(
            status_code=400,
            detail="Invalid project ID.",
        )

    if not file_id or len(file_id) > 128:
        raise HTTPException(
            status_code=400,
            detail="Invalid file ID.",
        )

    if not filename:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file has no valid filename.",
        )

    extension = Path(filename).suffix.lower()

    if extension not in SUPPORTED_EXTENSIONS:
        raise HTTPException(
            status_code=415,
            detail=f"File format {extension} is not supported.",
        )

    try:
        content = await file.read(MAX_UPLOAD_SIZE + 1)

        if len(content) > MAX_UPLOAD_SIZE:
            raise HTTPException(
                status_code=413,
                detail="The file exceeds the 50 MB upload limit.",
            )

        if not content:
            raise HTTPException(
                status_code=400,
                detail="The uploaded file is empty.",
            )

        try:
            extracted = extract_document(
                filename=filename,
                content=content,
            )

        except ValueError as error:
            raise HTTPException(
                status_code=422,
                detail=str(error),
            ) from error

        mime_type = (
            file.content_type
            or "application/octet-stream"
        )

        save_extracted_document(
            project_id=project_id,
            file_id=file_id,
            document=extracted,
            mime_type=mime_type,
            size_bytes=len(content),
        )

        return {
            "status": "success",
            "message": (
                "Document extracted and saved successfully."
            ),
            "project_id": project_id,
            "file_id": file_id,
            "stored_in_database": True,
            "document": {
                **extracted,
                "mime_type": mime_type,
                "size_bytes": len(content),
            },
        }

    except HTTPException:
        raise

    except Exception as error:
        logger.exception(
            "Document extraction or storage failed."
        )

        raise HTTPException(
            status_code=500,
            detail=(
                "LISCA encountered an unexpected "
                "document processing or storage error."
            ),
        ) from error

    finally:
        await file.close()
