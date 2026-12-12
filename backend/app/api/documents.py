
import logging
from pathlib import Path

from fastapi import (
    APIRouter,
    File,
    Form,
    HTTPException,
    UploadFile,
)

from app.database.database import save_extracted_document

from app.document_processing.extractors import (
    extract_document,
)


logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/projects",
    tags=["Project Documents"],
)

MAX_UPLOAD_SIZE = 50 * 1024 * 1024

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

    filename = (
        (file.filename or "")
        .replace("\\", "/")
        .split("/")[-1]
    )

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

        # Save extracted information in SQLite.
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
