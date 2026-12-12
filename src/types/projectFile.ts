
export interface StoredProjectFile {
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
