import { createHash } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

function storageRoot() {
  return process.env.FILE_STORAGE_PATH
    ? path.resolve(/* turbopackIgnore: true */ process.env.FILE_STORAGE_PATH)
    : path.join(process.cwd(), "storage");
}

function safeName(name: string) {
  return path.basename(name).replace(/[^\p{L}\p{N}._-]+/gu, "_");
}

export function hashBuffer(buffer: Buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

export async function saveUpload(
  file: File,
  projectId: string,
  documentId: string,
  version: number,
) {
  const buffer = Buffer.from(await file.arrayBuffer());
  return saveUploadBuffer(file.name, buffer, projectId, documentId, version);
}

export async function saveUploadBuffer(
  originalName: string,
  buffer: Buffer,
  projectId: string,
  documentId: string,
  version: number,
) {
  const directory = path.join(storageRoot(), projectId, documentId, String(version));
  await mkdir(directory, { recursive: true });
  const fileName = safeName(originalName);
  const filePath = path.join(directory, fileName);
  await writeFile(filePath, buffer);
  return { buffer, fileName, filePath, fileHash: hashBuffer(buffer) };
}

export async function deleteProjectStorage(projectId: string) {
  await rm(path.join(storageRoot(), projectId), { recursive: true, force: true });
}
