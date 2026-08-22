import type { ProjectDTO } from './project-schema';
import { validateProjectDTO } from './project-schema';

export type ProjectData = ProjectDTO;

const DB_NAME = 'coaster-hud-db';
const STORE_NAME = 'projects';

export async function initDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveProject(project: ProjectDTO): Promise<void> {
  const validation = validateProjectDTO(project);
  if (!validation.valid || !validation.data) {
    throw new Error(validation.error || 'Failed to validate project before saving.');
  }

  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(project);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function loadProjects(): Promise<ProjectDTO[]> {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      const results = (req.result as any[]) || [];
      const validProjects: ProjectDTO[] = [];
      for (const item of results) {
        const v = validateProjectDTO(item);
        if (v.valid && v.data) {
          validProjects.push(v.data);
        }
      }
      validProjects.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(validProjects);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function deleteProject(id: string): Promise<void> {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}
