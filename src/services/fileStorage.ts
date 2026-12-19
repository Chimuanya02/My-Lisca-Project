
import type { StoredProjectFile } from "../types/projectFile";

const DATABASE_NAME = "lisca-file-storage";
const DATABASE_VERSION = 1;
const STORE_NAME = "projectFiles";

const API_BASE_URL = "http://127.0.0.1:8000";

let databasePromise: Promise<IDBDatabase> | null = null;

// Metadata returned by the FastAPI backend.
export interface BackendProjectFile {
  id: string;
  project_id: string;
  name: string;
  relative_path: string;
  mime_type: string;
  size_bytes: number;
  last_modified: number;
  uploaded_at: string;
}

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) {
    return databasePromise;
  }

  databasePromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      databasePromise = null;

      reject(
        new Error("IndexedDB is not available in this browser.")
      );

      return;
    }

    const request = indexedDB.open(
      DATABASE_NAME,
      DATABASE_VERSION
    );

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, {
          keyPath: "id",
        });

        store.createIndex("projectId", "projectId", {
          unique: false,
        });
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      databasePromise = null;

      reject(
        request.error ??
          new Error("Could not open LISCA file storage.")
      );
    };

    request.onblocked = () => {
      databasePromise = null;

      reject(
        new Error(
          "File storage is blocked by another database connection."
        )
      );
    };
  });

  return databasePromise;
}

// Save a file in the old browser storage.
// Retained temporarily for migration compatibility.
export async function saveProjectFile(
  file: StoredProjectFile
): Promise<void> {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      STORE_NAME,
      "readwrite"
    );

    transaction.objectStore(STORE_NAME).put(file);

    transaction.oncomplete = () => resolve();

    transaction.onerror = () => {
      reject(
        transaction.error ??
          new Error("Could not save the uploaded file.")
      );
    };

    transaction.onabort = () => {
      reject(
        transaction.error ??
          new Error("The file-saving operation was cancelled.")
      );
    };
  });
}

// Retrieve old browser-stored files.
// These are needed for migration.
export async function getProjectFiles(
  projectId: string
): Promise<StoredProjectFile[]> {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      STORE_NAME,
      "readonly"
    );

    const request = transaction
      .objectStore(STORE_NAME)
      .index("projectId")
      .getAll(projectId);

    request.onsuccess = () => {
      resolve(request.result as StoredProjectFile[]);
    };

    request.onerror = () => {
      reject(
        request.error ??
          new Error("Could not retrieve project files.")
      );
    };
  });
}

// Delete an old browser-stored file.
// Do not use until its backend copy is verified.
export async function deleteProjectFile(
  fileId: string
): Promise<void> {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      STORE_NAME,
      "readwrite"
    );

    transaction.objectStore(STORE_NAME).delete(fileId);

    transaction.oncomplete = () => resolve();

    transaction.onerror = () => {
      reject(
        transaction.error ??
          new Error("Could not delete the project file.")
      );
    };

    transaction.onabort = () => {
      reject(
        transaction.error ??
          new Error("The file deletion was cancelled.")
      );
    };
  });
}

// Retrieve files stored on the FastAPI backend.
export async function getBackendProjectFiles(
  projectId: string
): Promise<BackendProjectFile[]> {
  const response = await fetch(
    `${API_BASE_URL}/api/projects/${encodeURIComponent(projectId)}/files`
  );

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      result.detail || "Could not retrieve project files from the backend."
    );
  }

  return result.files as BackendProjectFile[];
}

// Upload an original file to persistent backend storage.
export async function uploadProjectFileToBackend(
  projectId: string,
  file: File,
  relativePath: string
): Promise<BackendProjectFile> {
  const formData = new FormData();

  formData.append("file", file);
  formData.append("relative_path", relativePath);
  formData.append(
    "last_modified",
    String(file.lastModified)
  );

  const response = await fetch(
    `${API_BASE_URL}/api/projects/${encodeURIComponent(projectId)}/files`,
    {
      method: "POST",
      body: formData,
    }
  );

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      result.detail || `Could not upload ${file.name}.`
    );
  }

  return result.file as BackendProjectFile;
}

// Download the original file from backend storage.
export async function downloadBackendProjectFile(
  projectId: string,
  fileId: string
): Promise<Blob> {
  const response = await fetch(
    `${API_BASE_URL}/api/projects/${encodeURIComponent(projectId)}/files/${encodeURIComponent(fileId)}/download`
  );

  if (!response.ok) {
    const result = await response.json().catch(() => ({}));

    throw new Error(
      result.detail || "Could not download the original file."
    );
  }

  return response.blob();
}
