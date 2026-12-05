import type { Board } from "@/lib/vouchers.functions";
import { supabase } from "@/integrations/supabase/client";

export type PendingTask =
  | { kind: "client"; data: { voucherNo: string; clientName: string; date: string; notes: string; items: { item: string; quantity: string }[] } }
  | { kind: "delivery"; data: { deliveryNo: string; clientVoucherNo: string; clientName: string; date: string; notes: string; lines: { item: string; process: string; quantity: string }[] } }
  | { kind: "completed"; data: { voucherNo: string; completed: boolean } }
  | { kind: "outsourcing"; data: { date: string; partner: string; party: string; process: string; quantity: string; newPartner: boolean; newProcess: boolean } }
  | { kind: "transport"; data: { date: string; partner: string; client: string; direction: "Inwards" | "Outwards"; boxes: string; bags: string; covers: string; notes: string; newPartner: boolean } };

export type StoredTask = PendingTask & { id: number; ownerId: string };
const DB_NAME = "msulaim-offline";
const STORE = "outbox";
const BOARD_STORE = "board-snapshots";
const CHANGE_EVENT = "msulaim-outbox-change";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains(BOARD_STORE)) {
        db.createObjectStore(BOARD_STORE, { keyPath: "ownerId" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Offline storage is unavailable."));
  });
}

export async function currentOfflineUserId(): Promise<string | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session?.user.id ?? null;
}

export async function enqueueForCurrentUser(task: PendingTask): Promise<void> {
  await enqueueTasksForCurrentUser([task]);
}

export async function enqueueTasksForCurrentUser(tasks: PendingTask[]): Promise<void> {
  if (!tasks.length) return;
  const ownerId = await currentOfflineUserId();
  if (!ownerId) throw new Error("Sign in again before saving entries for offline sync.");
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    for (const task of tasks) tx.objectStore(STORE).add({ ...task, ownerId });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not save this entry offline."));
  });
  db.close();
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export async function listPending(): Promise<StoredTask[]> {
  const ownerId = await currentOfflineUserId();
  if (!ownerId) return [];
  const db = await openDb();
  const rows = await new Promise<StoredTask[]>((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result as StoredTask[]);
    request.onerror = () => reject(request.error ?? new Error("Could not read offline entries."));
  });
  db.close();
  return rows.filter((row) => row.ownerId === ownerId).sort((a, b) => a.id - b.id);
}

export async function saveBoardSnapshot(board: Board): Promise<void> {
  const ownerId = await currentOfflineUserId();
  if (!ownerId) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(BOARD_STORE, "readwrite");
    tx.objectStore(BOARD_STORE).put({ ownerId, board, savedAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not save the latest records on this device."));
  });
  db.close();
}

export async function readBoardSnapshot(ownerId: string): Promise<Board | null> {
  const db = await openDb();
  const saved = await new Promise<{ board: Board } | undefined>((resolve, reject) => {
    const request = db.transaction(BOARD_STORE, "readonly").objectStore(BOARD_STORE).get(ownerId);
    request.onsuccess = () => resolve(request.result as { board: Board } | undefined);
    request.onerror = () => reject(request.error ?? new Error("Could not read saved records."));
  });
  db.close();
  return saved?.board ?? null;
}

export async function removePending(id: number): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not clear the synced entry."));
  });
  db.close();
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export async function pendingCount(): Promise<number> {
  const ownerId = await currentOfflineUserId();
  if (!ownerId) return 0;
  const db = await openDb();
  const count = await new Promise<number>((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => {
      const rows = request.result as StoredTask[];
      resolve(rows.filter((row) => row.ownerId === ownerId).length);
    };
    request.onerror = () => reject(request.error ?? new Error("Could not read offline entries."));
  });
  db.close();
  return count;
}

/** Preserve outbox order: online saves wait behind earlier queued work. */
export function shouldQueueBeforeSave(isOnline: boolean, queued: number): boolean {
  return !isOnline || queued > 0;
}

export async function shouldQueueBeforeNetworkSave(): Promise<boolean> {
  if (!navigator.onLine) return true;
  try {
    return shouldQueueBeforeSave(true, await pendingCount());
  } catch {
    return false;
  }
}

export const outboxChangeEvent = CHANGE_EVENT;