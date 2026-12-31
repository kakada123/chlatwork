// Projects and recordings in this browser's IndexedDB. The API has no audio storage, and a project's
// recordings are far larger than localStorage allows.
import { parseProject, type Project } from "./project.ts";

const DATABASE = "chlatwork-voice-production";
let opening: Promise<IDBDatabase> | undefined;

function open() {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("projects", { keyPath: "id" }).createIndex("owner", "owner");
      request.result.createObjectStore("audio", { keyPath: ["project", "id"] }).createIndex("project", "project");
    };
    request.onsuccess = () => {
      const database = request.result;
      const forget = () => (opening = undefined);
      database.onversionchange = () => {
        database.close();
        forget();
      };
      database.onclose = forget;
      resolve(database);
    };
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    opening = undefined;
    throw error;
  });
  return opening;
}

async function transact<T>(
  stores: string[],
  mode: IDBTransactionMode,
  work: (transaction: IDBTransaction, done: (value: T) => void) => void,
): Promise<T> {
  const database = await open();
  return new Promise<T>((resolve, reject) => {
    const transaction = database.transaction(stores, mode);
    let value: T;
    // Resolve on completion, not on request success, so a saved result is really on disk.
    transaction.oncomplete = () => resolve(value);
    transaction.onerror = transaction.onabort = () => reject(transaction.error ?? new Error("Storage failed"));
    work(transaction, (result) => (value = result));
  });
}

export class ConflictError extends Error {}

export async function listProjects(owner: string): Promise<Project[]> {
  const rows = await transact<unknown[]>(["projects"], "readonly", (transaction, done) => {
    const request = transaction.objectStore("projects").index("owner").getAll(owner);
    request.onsuccess = () => done(request.result);
  });
  return rows
    .flatMap((row) => {
      try {
        return [parseProject(row, owner)];
      } catch {
        // One unreadable project must not hide the others.
        return [];
      }
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Saves only over the revision that was loaded, so a second tab cannot erase newer work. */
export async function saveProject(project: Project): Promise<number> {
  const revision = project.revision + 1;
  let conflict = false;
  // Vue proxies cannot be cloned into the database.
  const row = { ...(JSON.parse(JSON.stringify(project)) as Project), revision };
  await transact<void>(["projects"], "readwrite", (transaction) => {
    const store = transaction.objectStore("projects");
    const current = store.get(project.id);
    current.onsuccess = () => {
      if (current.result && current.result.revision !== project.revision) conflict = true;
      else if (!current.result && project.revision) conflict = true;
      else store.put(row);
    };
  });
  if (conflict) throw new ConflictError("Project changed elsewhere");
  return revision;
}

export async function saveAudio(project: string, id: string, pcm: Blob) {
  // Safari can lose blobs that are slices of a network response. Bytes are stored instead.
  const bytes = await pcm.arrayBuffer();
  await transact<void>(["audio"], "readwrite", (transaction) => {
    transaction.objectStore("audio").put({ project, id, bytes, at: Date.now() });
  });
}

// Another tab may have stored a recording it has not yet written into its project.
const SWEEP_AFTER_MS = 86_400_000;

/** Loads the recordings a project uses and deletes older ones no take refers to any more. */
export async function loadAudio(project: string, used: ReadonlySet<string>): Promise<Map<string, Blob>> {
  return transact(["audio"], "readwrite", (transaction, done) => {
    const found = new Map<string, Blob>();
    done(found);
    const request = transaction.objectStore("audio").index("project").openCursor(project);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const { id, bytes, at } = cursor.value as { id: string; bytes: ArrayBuffer; at: number };
      if (used.has(id)) found.set(id, new Blob([bytes]));
      else if (at < Date.now() - SWEEP_AFTER_MS) cursor.delete();
      cursor.continue();
    };
  });
}

export async function deleteProject(id: string) {
  await transact<void>(["projects", "audio"], "readwrite", (transaction) => {
    transaction.objectStore("projects").delete(id);
    const request = transaction.objectStore("audio").index("project").openKeyCursor(id);
    request.onsuccess = () => {
      if (!request.result) return;
      transaction.objectStore("audio").delete(request.result.primaryKey);
      request.result.continue();
    };
  });
}
