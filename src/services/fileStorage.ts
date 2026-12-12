
import type { StoredProjectFile } from "../types/projectFile";

const DATABASE_NAME = "lisca-file-storage";
const DATABASE_VERSION = 1;
const STORE_NAME = "projectFiles";

let databasePromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) {
    return databasePromise;
  }

  databasePromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      databasePromise = null;
      reject(new Error("IndexedDB is not available in this browser."));
      return;
    }

    const request = indexedDB.open(
      DATABASE_NAME,
      DATABASE_VERSION
    );

    request.onupgradeneeded = () => {
      const database = request.result;

      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, {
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

export async function saveProjectFile(
  file: StoredProjectFile
): Promise<void> {
  const database = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(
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

export async function getProjectFiles(
  projectId: string
): Promise<StoredProjectFile[]> {
  const database = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(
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

export async function deleteProjectFile(
  fileId: string
): Promise<void> {
  const database = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(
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
