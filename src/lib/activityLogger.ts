import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
import { ActivityHistory } from '../types';

/**
 * Records an audit log entry asynchronously without blocking user-facing
 * database mutations on a second Firestore network roundtrip.
 */
export const logActivity = (
  action: string,
  performedBy: string,
  resourceId: string,
  resourceType: ActivityHistory['resourceType'],
  details: string
): Promise<void> => {
  void addDoc(collection(db, 'auditLogs'), {
    action,
    performedBy,
    resourceId,
    resourceType,
    details,
    timestamp: serverTimestamp(),
  }).catch((error) => {
    console.error('Failed to log activity:', error);
  });

  return Promise.resolve();
};

