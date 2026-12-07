import type { ExpenseCategory, SplitType } from "@/types";

export interface QueuedExpensePayload {
  id: string;
  trip_id: string;
  title: string;
  amount: number;
  currency: string;
  amount_in_base: number;
  category: ExpenseCategory;
  expense_date: string;
  paid_by: string;
  split_type: SplitType;
  is_fixed_cost: boolean;
  notes: string | null;
  splits: { member_id: string; amount: number; override_eligible: boolean }[];
  queued_at: string;
}

const DB_NAME = "tripsplit_offline";
const STORE_NAME = "expense_queue";
const DB_VERSION = 1;

function openQueueDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueOfflineExpense(item: QueuedExpensePayload): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openQueueDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getQueuedExpenses(tripId?: string): Promise<QueuedExpensePayload[]> {
  if (typeof indexedDB === "undefined") return [];
  const db = await openQueueDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const items = (req.result as QueuedExpensePayload[]) ?? [];
      resolve(tripId ? items.filter((i) => i.trip_id === tripId) : items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function removeQueuedExpense(id: string): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openQueueDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
