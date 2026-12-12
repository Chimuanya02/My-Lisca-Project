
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
  deleteProjectFile,
  getProjectFiles,
  saveProjectFile,
} from "../../services/fileStorage";

interface StoredProjectFile {
  id: string;
  projectId: string;
  name: string;
  relativePath: string;
  mimeType: string;
  size: number;
  lastModified: number;
  uploadedAt: string;
  blob: Blob;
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

// Keep individual uploads manageable in this local version.
const MAX_FILE_SIZE = 50 * 1024 * 1024;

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

function getFileKey(
  file: Pick<
    StoredProjectFile,
    "relativePath" | "size" | "lastModified"
  >
): string {
  return [
    file.relativePath,
    file.size,
    file.lastModified,
  ].join("::");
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

export default function ProjectFiles({
  projectId,
}: ProjectFilesProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const [files, setFiles] = useState<StoredProjectFile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [analyzingFileId, setAnalyzingFileId] = useState<string | null>(null);

  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  // Enable folder selection in supported browsers such as Chrome.
  useEffect(() => {
    folderInputRef.current?.setAttribute("webkitdirectory", "");
    folderInputRef.current?.setAttribute("directory", "");
  }, []);

  // Retrieve only the files belonging to this project.
  const loadFiles = useCallback(async () => {
    setIsLoading(true);

    try {
      const savedFiles = await getProjectFiles(projectId);

      savedFiles.sort(
        (a, b) =>
          new Date(b.uploadedAt).getTime() -
          new Date(a.uploadedAt).getTime()
      );

      setFiles(savedFiles);
      setErrorMessage("");
    } catch (error) {
      console.error("Unable to load project files:", error);

      setErrorMessage(
        "Could not access project file storage. Please check your browser storage settings."
      );
    } finally {
      setIsLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  // Upload selected files into IndexedDB.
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

    const existingKeys = new Set(
      files.map((file) => getFileKey(file))
    );

    try {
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

        const record: StoredProjectFile = {
          id: crypto.randomUUID(),
          projectId,
          name: file.name,
          relativePath,
          mimeType:
            file.type || "application/octet-stream",
          size: file.size,
          lastModified: file.lastModified,
          uploadedAt: new Date().toISOString(),
          blob: file,
        };

        try {
          await saveProjectFile(record);

          existingKeys.add(key);
          uploaded++;
        } catch (error) {
          console.error(
            `Could not save ${file.name}:`,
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
          "Some files could not be saved. Check available browser storage and try again."
        );
      }
    } finally {
      setIsUploading(false);
    }
  }

  // Handle file and folder selection.
  function handleInputChange(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const selectedFiles = Array.from(
      event.currentTarget.files ?? []
    );

    event.currentTarget.value = "";

    void uploadSelectedFiles(selectedFiles);
  }


  // Send an uploaded document to LISCA's Python backend.
 
async function handleAnalyze(file: StoredProjectFile) {
  setAnalyzingFileId(file.id);
  setStatusMessage("");
  setErrorMessage("");

  let extractionCompleted = false;

  try {
    // STEP 1: Prepare the original uploaded document.
    const formData = new FormData();

    formData.append("file_id", file.id);

    const originalFile = new File(
      [file.blob],
      file.name,
      {
        type: file.mimeType || "application/octet-stream",
        lastModified: file.lastModified,
      }
    );

    formData.append("file", originalFile);

    // STEP 2: Extract document contents.
    const extractionResponse = await fetch(
      `http://127.0.0.1:8000/api/projects/${encodeURIComponent(projectId)}/documents/extract`,
      {
        method: "POST",
        body: formData,
      }
    );

    const extractionResult = await extractionResponse
      .json()
      .catch(() => ({}));

    if (!extractionResponse.ok) {
      throw new Error(
        extractionResult.detail ||
        "Document extraction failed."
      );
    }

    extractionCompleted = true;

    // STEP 3: Notify the user that indexing is starting.
    setStatusMessage(
      `${file.name}: document extracted successfully. Creating semantic index...`
    );

    // STEP 4: Generate and save semantic embeddings.
    const indexingResponse = await fetch(
      `http://127.0.0.1:8000/api/projects/${encodeURIComponent(projectId)}/documents/${encodeURIComponent(file.id)}/index`,
      {
        method: "POST",
      }
    );

    const indexingResult = await indexingResponse
      .json()
      .catch(() => ({}));

    if (!indexingResponse.ok) {
      throw new Error(
        indexingResult.detail ||
        "Semantic indexing failed."
      );
    }

    // STEP 5: Display the completed result.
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
    console.error("Document processing failed:", error);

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


  // Download an uploaded file.
  function handleDownload(file: StoredProjectFile) {
    const downloadUrl = URL.createObjectURL(file.blob);

    const link = document.createElement("a");

    link.href = downloadUrl;
    link.download = file.name;

    document.body.appendChild(link);
    link.click();
    link.remove();

    window.setTimeout(() => {
      URL.revokeObjectURL(downloadUrl);
    }, 1000);
  }

  // Remove an uploaded file.
  async function handleDelete(file: StoredProjectFile) {
    const confirmed = window.confirm(
      `Are you sure you want to remove "${file.name}" from this project?`
    );

    if (!confirmed) {
      return;
    }

    setErrorMessage("");
    setStatusMessage("");

    try {
      await deleteProjectFile(file.id);
      await loadFiles();

      setStatusMessage(`${file.name} was removed.`);
    } catch (error) {
      console.error("Unable to delete file:", error);

      setErrorMessage(
        "The file could not be removed. Please try again."
      );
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
            onClick={() => folderInputRef.current?.click()}
            disabled={isUploading}
          >
            <FolderUp size={16} />
            Upload folder
          </button>

          <button
            type="button"
            className="primary-button"
            onClick={() => fileInputRef.current?.click()}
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
        <p className="file-status-message" role="status">
          {statusMessage}
        </p>
      )}

      {errorMessage && (
        <p className="file-error-message" role="alert">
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

                {/* Analyse button */}
                <button
                  type="button"
                  className="file-analyze-button"
                  disabled={analyzingFileId !== null}
                  onClick={() => void handleAnalyze(file)}
                  title="Analyse this document"
                >
                  {analyzingFileId === file.id ? (
                    <>
                      <LoaderCircle size={15} className="upload-spinner" />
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
                  onClick={() => handleDownload(file)}
                >
                  <Download size={17} />
                </button>

                <button
                  type="button"
                  className="file-action-button delete"
                  title="Remove file"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => void handleDelete(file)}
                >
                  <Trash2 size={17} />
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
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
          >
            <Upload size={16} />
            Choose files
          </button>

        </div>

      )}

      {/* Storage explanation */}
      <p className="project-storage-note">
        Files are currently stored locally in this browser.
        AI document analysis and cloud synchronisation
        will be added through the LISCA backend.
      </p>

    </section>
  );
}
