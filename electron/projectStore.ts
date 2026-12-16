import { app } from 'electron';
import fs from 'fs';
import path from 'path';

export function getProjectsRootDir(): string {
  const videosDir = app.getPath('videos');
  const root = path.join(videosDir, 'LuminaStudio', 'projects');
  if (!fs.existsSync(root)) {
    fs.mkdirSync(root, { recursive: true });
  }
  return root;
}

export function getProjectDir(projectId: string): string {
  const safeId = projectId.replace(/[^a-zA-Z0-9_-]/g, '');
  return path.join(getProjectsRootDir(), safeId);
}

export function buildMediaUrl(projectId: string, filename: string): string {
  return `lumina-media://project/${encodeURIComponent(projectId)}/${encodeURIComponent(filename)}`;
}

export function saveProjectJson(project: Record<string, any>): void {
  const dir = getProjectDir(project.id);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const toSave = { ...project };
  delete toSave.videoUrl;
  fs.writeFileSync(
    path.join(dir, 'project.json'),
    JSON.stringify(toSave, null, 2),
    'utf-8'
  );
}

export function loadProjectById(projectId: string): Record<string, any> | null {
  const dir = getProjectDir(projectId);
  const jsonPath = path.join(dir, 'project.json');
  if (!fs.existsSync(jsonPath)) return null;
  const data = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
  if (data.videoFile && data.videoFile !== '__demo__') {
    data.videoUrl = buildMediaUrl(data.id, data.videoFile);
  }
  return data;
}

export function listProjects(): Record<string, any>[] {
  const root = getProjectsRootDir();
  if (!fs.existsSync(root)) return [];

  const entries = fs.readdirSync(root, { withFileTypes: true });
  const results: Record<string, any>[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const jsonPath = path.join(root, entry.name, 'project.json');
    if (!fs.existsSync(jsonPath)) continue;
    try {
      const data = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
      results.push({
        id: data.id,
        name: data.name,
        createdAt: data.createdAt,
        width: data.width,
        height: data.height,
        fps: data.fps,
        durationMs: data.durationMs,
        videoUrl:
          data.videoFile && data.videoFile !== '__demo__'
            ? buildMediaUrl(data.id, data.videoFile)
            : undefined,
      });
    } catch {
      // skip corrupted project
    }
  }

  results.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  return results;
}

export function deleteProjectById(projectId: string): boolean {
  const dir = getProjectDir(projectId);
  if (!fs.existsSync(dir)) return false;
  fs.rmSync(dir, { recursive: true, force: true });
  return true;
}
