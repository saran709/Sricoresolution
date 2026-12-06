import {
  DocumentData,
  DocumentReference,
  DocumentSnapshot,
  Query,
  QuerySnapshot,
  WriteBatch,
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromCache,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';

/**
 * Hydrates immediately from Firestore's local IndexedDB cache when available,
 * then fetches fresh data from the server to reconcile any updates.
 */
export async function getDocWithCacheHint<T = DocumentData>(
  ref: DocumentReference<T>,
  onCached?: (snapshot: DocumentSnapshot<T>) => void
): Promise<DocumentSnapshot<T>> {
  if (onCached) {
    try {
      const cached = await getDocFromCache(ref);
      if (cached.exists()) {
        onCached(cached);
      }
    } catch {
      // Cache miss is expected on first visit or in memory-only mode
    }
  }
  return getDoc(ref);
}

/**
 * Hydrates a collection query immediately from Firestore's local IndexedDB cache
 * if available, then reconciles with a fresh server fetch.
 */
export async function getDocsWithCacheHint<T = DocumentData>(
  q: Query<T>,
  onCached?: (snapshot: QuerySnapshot<T>) => void
): Promise<QuerySnapshot<T>> {
  if (onCached) {
    try {
      const cached = await getDocsFromCache(q);
      if (!cached.empty) {
        onCached(cached);
      }
    } catch {
      // Cache miss is expected on first visit
    }
  }
  return getDocs(q);
}

/**
 * Commits an array of Firestore writes in atomic WriteBatch chunks (max 450 ops per batch
 * to stay safely under Firestore's 500-write batch limit).
 */
export async function commitInBatches<T>(
  items: T[],
  applyToBatch: (batch: WriteBatch, item: T, index: number) => void,
  chunkSize = 450,
  onProgress?: (completed: number, total: number) => void
): Promise<void> {
  if (items.length === 0) return;

  const safeChunkSize = Math.max(1, Math.min(chunkSize, 450));
  let completed = 0;

  for (let start = 0; start < items.length; start += safeChunkSize) {
    const slice = items.slice(start, start + safeChunkSize);
    const batch = writeBatch(db);
    slice.forEach((item, offset) => {
      applyToBatch(batch, item, start + offset);
    });
    await batch.commit();
    completed += slice.length;
    if (onProgress) {
      onProgress(completed, items.length);
    }
  }
}
