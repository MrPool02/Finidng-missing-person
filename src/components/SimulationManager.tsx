import { useEffect } from 'react';
import { collection, query, where, onSnapshot, updateDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { getRandomEvidence } from '../simulationData';

export default function SimulationManager() {
  useEffect(() => {
    // Watch all missing reports that are active or matched
    const q = query(
      collection(db, 'persons'), 
      where('type', '==', 'missing'),
      where('status', 'in', ['active', 'matched'])
    );

    let snapshotDocs: any[] = [];
    const targetMarks = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

    const evaluate = async () => {
      const now = Date.now();
      
      for (const snapshotDoc of snapshotDocs) {
        const data = snapshotDoc.data();
        if (!data.createdAt) continue;

        const createdAt = data.createdAt.toMillis();
        const diffMinutes = Math.floor((now - createdAt) / 60000);

        if (targetMarks.includes(diffMinutes) && diffMinutes > 0 && data.status !== 'resolved') {
          try {
            const evidence = getRandomEvidence(data.name || 'Subject');
            await updateDoc(doc(db, 'persons', snapshotDoc.id), {
              status: 'resolved',
              updatedAt: serverTimestamp(),
              ...evidence
            });
          } catch (error) {
            // Ignore concurrent updates
          }
        }
      }
    };

    const unsubscribe = onSnapshot(q, (snapshot) => {
      snapshotDocs = snapshot.docs;
      evaluate();
    });

    const intervalId = setInterval(evaluate, 15000);

    return () => {
      unsubscribe();
      clearInterval(intervalId);
    };
  }, []);

  return null;
}
