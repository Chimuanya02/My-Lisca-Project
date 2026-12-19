
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import type { ChangeEvent } from "react";

import {
  BrainCircuit,
  Download,
  FileText,
  FolderUp,
  HardDrive,
  LoaderCircle,
  Trash2,
  Upload,
} from "lucide-react";

import {
  getProjectFiles,
  deleteProjectFile,
  getBackendProjectFiles,
  uploadProjectFileToBackend,
  downloadBackendProjectFile,
} from "../../services/fileStorage";

import type {
  BackendProjectFile,
} from "../../services/fileStorage";

interface ProjectFileItem {
  id: string;
  projectId: string;
  name: string;
  relativePath: string;
  mimeType: string;
  size: number;
  lastModified: number;
  uploadedAt: string;
}

// File extensions accepted by LISCA.
const SUPPORTED_EXTENSIONS = new Set([
  ".pdf",
  ".doc",
  ".docx",
  ".txt",
  ".rtf",
  ".ppt",
  ".pptx",
  ".xls",
  ".xlsx",
  ".csv",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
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
  ".md",
]);

const ACCEPTED_FILE_TYPES = Array.from(
  SUPPORTED_EXTENSIONS
).join(",");

const MAX_FILE_SIZE = 50 * 1024 * 1024;

const API_BASE_URL = "http://127.0.0.1:8000";

// Prevent simultaneous migration attempts for the same project.
const migrationLocks = new Map<string, Promise<void>>();

interface ProjectFilesProps {
  projectId: string;
}

function getFileExtension(fileName: string): string {
  const lastDot = fileName.lastIndexOf(".");

  if (lastDot === -1) {
    return "";
  }

  return fileName.slice(lastDot).toLowerCase();
}

function getRelativePath(file: File): string {
  const folderFile = file as File & {
    webkitRelativePath?: string;
  };

  return folderFile.webkitRelativePath || file.name;
}

function getFileKey(file: {
  relativePath: string;
  size: number;
  lastModified: number;
}): string {
  return [
    file.relativePath,
    file.size,
    file.lastModified,
  ].join("::");
}

function mapBackendFile(
  file: BackendProjectFile
): ProjectFileItem {
  return {
    id: file.id,
    projectId: file.project_id,
    name: file.name,
    relativePath: file.relative_path,
    mimeType: file.mime_type,
    size: file.size_bytes,
    lastModified: file.last_modified,
    uploadedAt: file.uploaded_at,
  };
}

function formatFileSize(size: number): string {
  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

// Migrate old browser-stored files to backend storage.
// Old browser copies are deleted only after backend verification.
async function migrateLegacyFiles(
  projectId: string
): Promise<void> {
  const legacyFiles = await getProjectFiles(projectId);

  if (legacyFiles.length === 0) {
    return;
  }

  let backendFiles = await getBackendProjectFiles(projectId);

  const existingKeys = new Set(
    backendFiles.map((file) =>
      getFileKey({
        relativePath: file.relative_path,
        size: file.size_bytes,
        lastModified: file.last_modified,
      })
    )
  );

  for (const oldFile of legacyFiles) {
    const key = getFileKey({
      relativePath: oldFile.relativePath,
      size: oldFile.size,
      lastModified: oldFile.lastModified,
    });

    if (!existingKeys.has(key)) {
      const originalFile = new File(
        [oldFile.blob],
        oldFile.name,
        {
          type:
            oldFile.mimeType ||
            "application/octet-stream",
          lastModified: oldFile.lastModified,
        }
      );

      await uploadProjectFileToBackend(
        projectId,
        originalFile,
        oldFile.relativePath
      );

      existingKeys.add(key);
    }

    // Verify that the original file now exists on the backend.
    backendFiles = await getBackendProjectFiles(projectId);

    const verified = backendFiles.some(
      (file) =>
        getFileKey({
          relativePath: file.relative_path,
          size: file.size_bytes,
          lastModified: file.last_modified,
        }) === key
    );

    if (verified) {
      await deleteProjectFile(oldFile.id);
    } else {
      throw new Error(
        `Could not verify migration of ${oldFile.name}.`
      );
    }
  }
}

export default function ProjectFiles({
  projectId,
}: ProjectFilesProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const [files, setFiles] = useState<ProjectFileItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);

  const [analyzingFileId, setAnalyzingFileId] =
    useState<string | null>(null);

    const [deletingFileId, setDeletingFileId] =
  useState<string | null>(null);

  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    folderInputRef.current?.setAttribute(
      "webkitdirectory",
      ""
    );

    folderInputRef.current?.setAttribute(
      "directory",
      ""
    );
  }, []);

  // Load files from persistent backend storage.
  const loadFiles = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage("");

    try {
      // Avoid running the same migration simultaneously.
      let migration = migrationLocks.get(projectId);

      if (!migration) {
        migration = migrateLegacyFiles(projectId);

        migrationLocks.set(projectId, migration);
      }

      try {
        await migration;
      } finally {
        if (migrationLocks.get(projectId) === migration) {
          migrationLocks.delete(projectId);
        }
      }

      const backendFiles =
        await getBackendProjectFiles(projectId);

      const mappedFiles = backendFiles
        .map(mapBackendFile)
        .sort(
          (a, b) =>
            new Date(b.uploadedAt).getTime() -
            new Date(a.uploadedAt).getTime()
        );

      setFiles(mappedFiles);
    } catch (error) {
      console.error(
        "Unable to load or migrate project files:",
        error
      );

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Could not access project file storage."
      );

      // Still display files that are already on the backend.
      try {
        const backendFiles =
          await getBackendProjectFiles(projectId);

        setFiles(backendFiles.map(mapBackendFile));
      } catch {
        setFiles([]);
      }
    } finally {
      setIsLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  // Upload selected files directly to FastAPI.
  async function uploadSelectedFiles(
    selectedFiles: File[]
  ) {
    if (selectedFiles.length === 0) {
      return;
    }

    setIsUploading(true);
    setStatusMessage("");
    setErrorMessage("");

    let uploaded = 0;
    let unsupported = 0;
    let tooLarge = 0;
    let duplicates = 0;
    let failed = 0;

    try {
      const backendFiles =
        await getBackendProjectFiles(projectId);

      const existingKeys = new Set(
        backendFiles.map((file) =>
          getFileKey({
            relativePath: file.relative_path,
            size: file.size_bytes,
            lastModified: file.last_modified,
          })
        )
      );

      for (const file of selectedFiles) {
        const extension = getFileExtension(file.name);

        if (!SUPPORTED_EXTENSIONS.has(extension)) {
          unsupported++;
          continue;
        }

        if (file.size > MAX_FILE_SIZE) {
          tooLarge++;
          continue;
        }

        if (file.size === 0) {
          failed++;
          continue;
        }

        const relativePath = getRelativePath(file);

        const key = getFileKey({
          relativePath,
          size: file.size,
          lastModified: file.lastModified,
        });

        if (existingKeys.has(key)) {
          duplicates++;
          continue;
        }

        try {
          await uploadProjectFileToBackend(
            projectId,
            file,
            relativePath
          );

          existingKeys.add(key);
          uploaded++;
        } catch (error) {
          console.error(
            `Could not upload ${file.name}:`,
            error
          );

          failed++;
        }
      }

      await loadFiles();

      const report = [
        `${uploaded} uploaded`,
        unsupported > 0
          ? `${unsupported} unsupported`
          : "",
        tooLarge > 0
          ? `${tooLarge} exceeded the 50 MB limit`
          : "",
        duplicates > 0
          ? `${duplicates} duplicate files skipped`
          : "",
        failed > 0
          ? `${failed} failed`
          : "",
      ].filter(Boolean);

      setStatusMessage(report.join(" · "));

      if (failed > 0) {
        setErrorMessage(
          "Some files could not be uploaded. Check the backend terminal for details."
        );
      }
    } catch (error) {
      console.error("Upload operation failed:", error);

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Could not upload the selected files."
      );
    } finally {
      setIsUploading(false);
    }
  }

  function handleInputChange(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const selectedFiles = Array.from(
      event.currentTarget.files ?? []
    );

    event.currentTarget.value = "";

    void uploadSelectedFiles(selectedFiles);
  }

  // Extract and index a file using its backend-generated ID.
  async function handleAnalyze(file: ProjectFileItem) {
    setAnalyzingFileId(file.id);
    setStatusMessage("");
    setErrorMessage("");

    let extractionCompleted = false;

    try {
      // Retrieve the original file from backend storage.
      const originalBlob =
        await downloadBackendProjectFile(
          projectId,
          file.id
        );

      const originalFile = new File(
        [originalBlob],
        file.name,
        {
          type:
            file.mimeType ||
            "application/octet-stream",
          lastModified: file.lastModified,
        }
      );

      // Prepare the extraction request.
      const formData = new FormData();

      formData.append("file_id", file.id);
      formData.append("file", originalFile);

      const extractionResponse = await fetch(
        `${API_BASE_URL}/api/projects/${encodeURIComponent(projectId)}/documents/extract`,
        {
          method: "POST",
          body: formData,
        }
      );

      const extractionResult =
        await extractionResponse
          .json()
          .catch(() => ({}));

      if (!extractionResponse.ok) {
        throw new Error(
          extractionResult.detail ||
            "Document extraction failed."
        );
      }

      extractionCompleted = true;

      setStatusMessage(
        `${file.name}: document extracted successfully. Creating semantic index...`
      );

      // Generate semantic embeddings.
      const indexingResponse = await fetch(
        `${API_BASE_URL}/api/projects/${encodeURIComponent(projectId)}/documents/${encodeURIComponent(file.id)}/index`,
        {
          method: "POST",
        }
      );

      const indexingResult =
        await indexingResponse
          .json()
          .catch(() => ({}));

      if (!indexingResponse.ok) {
        throw new Error(
          indexingResult.detail ||
            "Semantic indexing failed."
        );
      }

      const characters =
        extractionResult.document?.character_count ?? 0;

      const sections =
        extractionResult.document?.section_count ?? 0;

      const chunks =
        indexingResult.chunks_indexed ?? 0;

      setStatusMessage(
        `${file.name}: successfully extracted and indexed. ` +
          `${characters.toLocaleString()} characters, ` +
          `${sections} sections and ${chunks} searchable chunks.`
      );
    } catch (error) {
      console.error(
        "Document processing failed:",
        error
      );

      const message =
        error instanceof Error
          ? error.message
          : "Unable to process this document.";

      setErrorMessage(
        extractionCompleted
          ? `Document extracted and saved, but indexing failed: ${message}. You can retry Analyse.`
          : message
      );
    } finally {
      setAnalyzingFileId(null);
    }
  }

  // Download an original file from the backend.
  async function handleDownload(file: ProjectFileItem) {
    setErrorMessage("");

    try {
      const blob = await downloadBackendProjectFile(
        projectId,
        file.id
      );

      const downloadUrl = URL.createObjectURL(blob);

      const link = document.createElement("a");

      link.href = downloadUrl;
      link.download = file.name;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => {
        URL.revokeObjectURL(downloadUrl);
      }, 1000);
    } catch (error) {
      console.error("Download failed:", error);

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "The file could not be downloaded."
      );
    }
  }

  // Deletion will be enabled after the backend cleanup endpoint is added.
  
async function handleDelete(file: ProjectFileItem) {
  const confirmed = window.confirm(
    `Are you sure you want to delete "${file.name}"?\n\nThis will permanently remove the original file, extracted document and semantic knowledge associated with it.`
  );

  if (!confirmed) {
    return;
  }

  setDeletingFileId(file.id);
  setStatusMessage("");
  setErrorMessage("");

  try {
    const response = await fetch(
      `${API_BASE_URL}/api/projects/${encodeURIComponent(projectId)}/files/${encodeURIComponent(file.id)}`,
      {
        method: "DELETE",
      }
    );

    const result = await response
      .json()
      .catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        result.detail || "File deletion failed."
      );
    }

    setStatusMessage(
      `${file.name} and its associated document data were deleted successfully.`
    );

    await loadFiles();

  } catch (error) {
    console.error("File deletion failed:", error);

    setErrorMessage(
      error instanceof Error
        ? error.message
        : "LISCA could not delete this file."
    );

  } finally {
    setDeletingFileId(null);
  }
}

  return (
    <section className="project-files-panel">

      {/* File manager heading */}
      <div className="project-files-header">

        <div>
          <div className="project-files-title">
            <HardDrive size={19} />

            <h2>Project files</h2>

            <span className="file-count">
              {files.length}
            </span>
          </div>

          <p>
            Manage the documents and resources belonging
            to this project.
          </p>
        </div>

        <div className="project-files-actions">

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ACCEPTED_FILE_TYPES}
            onChange={handleInputChange}
            hidden
          />

          <input
            ref={folderInputRef}
            type="file"
            multiple
            accept={ACCEPTED_FILE_TYPES}
            onChange={handleInputChange}
            hidden
          />

          <button
            type="button"
            className="secondary-button"
            onClick={() =>
              folderInputRef.current?.click()
            }
            disabled={isUploading}
          >
            <FolderUp size={16} />
            Upload folder
          </button>

          <button
            type="button"
            className="primary-button"
            onClick={() =>
              fileInputRef.current?.click()
            }
            disabled={isUploading}
          >
            {isUploading ? (
              <LoaderCircle
                size={16}
                className="upload-spinner"
              />
            ) : (
              <Upload size={16} />
            )}

            Upload files
          </button>

        </div>
      </div>

      {/* Upload information */}
      <div className="project-upload-notice">
        <FileText size={17} />

        <span>
          PDF, Word, PowerPoint, Excel, CSV, images,
          code and other supported formats. Maximum
          50 MB per file.
        </span>
      </div>

      {/* Status messages */}
      {statusMessage && (
        <p
          className="file-status-message"
          role="status"
        >
          {statusMessage}
        </p>
      )}

      {errorMessage && (
        <p
          className="file-error-message"
          role="alert"
        >
          {errorMessage}
        </p>
      )}

      {/* Loading state */}
      {isLoading ? (

        <div className="project-files-empty">
          <LoaderCircle
            size={25}
            className="upload-spinner"
          />

          <p>Loading project files...</p>
        </div>

      ) : files.length > 0 ? (

        /* Uploaded file list */
        <div className="project-files-list">

          {files.map((file) => (

            <article
              className="project-file-row"
              key={file.id}
            >

              <div className="project-file-icon">
                <FileText size={20} />
              </div>

              <div className="project-file-information">

                <strong title={file.name}>
                  {file.name}
                </strong>

                <span title={file.relativePath}>
                  {file.relativePath}
                </span>

                <small>
                  {formatFileSize(file.size)}
                  {" · "}
                  {new Date(
                    file.uploadedAt
                  ).toLocaleDateString()}
                </small>

              </div>

              <div className="project-file-actions">

                <button
                  type="button"
                  className="file-analyze-button"
                  disabled={
                    analyzingFileId !== null ||
                    isUploading
                  }
                  onClick={() =>
                    void handleAnalyze(file)
                  }
                  title="Analyse this document"
                >
                  {analyzingFileId === file.id ? (
                    <>
                      <LoaderCircle
                        size={15}
                        className="upload-spinner"
                      />
                      Analysing...
                    </>
                  ) : (
                    <>
                      <BrainCircuit size={15} />
                      Analyse
                    </>
                  )}
                </button>

                <button
                  type="button"
                  className="file-action-button"
                  title="Download file"
                  aria-label={`Download ${file.name}`}
                  onClick={() =>
                    void handleDownload(file)
                  }
                >
                  <Download size={17} />
                </button>

                
<button
  type="button"
  className="file-action-button delete"
  title={
    deletingFileId === file.id
      ? "Deleting file..."
      : "Delete file"
  }
  aria-label={`Delete ${file.name}`}
  disabled={
    deletingFileId !== null ||
    analyzingFileId !== null ||
    isUploading
  }
  onClick={() => void handleDelete(file)}
>
  {deletingFileId === file.id ? (
    <LoaderCircle
      size={17}
      className="upload-spinner"
    />
  ) : (
    <Trash2 size={17} />
  )}
</button>


              </div>

            </article>

          ))}

        </div>

      ) : (

        /* Empty state */
        <div className="project-files-empty">

          <div className="project-files-empty-icon">
            <Upload size={27} />
          </div>

          <h3>No files uploaded yet</h3>

          <p>
            Upload project documents or an entire folder
            to start organising your project resources.
          </p>

          <button
            type="button"
            className="secondary-button"
            onClick={() =>
              fileInputRef.current?.click()
            }
            disabled={isUploading}
          >
            <Upload size={16} />
            Choose files
          </button>

        </div>

      )}

      {/* Storage explanation */}
      <p className="project-storage-note">
        Files are stored persistently on the LISCA backend
        and shared across browsers connected to this backend.
      </p>

    </section>
  );
}
