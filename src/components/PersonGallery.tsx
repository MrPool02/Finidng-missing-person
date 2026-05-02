import React, { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot, updateDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Person, PersonType } from '../types';
import { Locate, Calendar, Filter, Grid, List as ListIcon, Search, Timer, CheckCircle2, X, ExternalLink, ShieldCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import CaseTimer from './CaseTimer';
import { getRandomEvidence } from '../simulationData';

interface PersonGalleryProps {
  type: PersonType;
}

export default function PersonGallery({ type }: PersonGalleryProps) {
  const [persons, setPersons] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);

  const toggleStatus = async (person: Person, e: React.MouseEvent) => {
    e.stopPropagation();
    const isResolving = person.status !== 'resolved';
    const newStatus = isResolving ? 'resolved' : 'active';
    
    try {
      const updateData: any = {
        status: newStatus,
        updatedAt: serverTimestamp()
      };

      if (isResolving && !person.aiAnalysis) {
        const evidence = getRandomEvidence(person.name || 'Subject');
        Object.assign(updateData, evidence);
      }

      await updateDoc(doc(db, 'persons', person.id), updateData);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `persons/${person.id}`);
    }
  };

  useEffect(() => {
    // We query all persons and filter in memory to allow "resolved" missing cases 
    // to appear in the "Found" tab without complex composite indexes or multiple queries.
    const q = query(
      collection(db, 'persons')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as Person))
        // Filter and sort in memory
        // If type missing: show active
        // If type found: show all found reports + resolved missing cases
        .filter(p => {
          if (type === 'missing') {
            return p.status === 'active' || p.status === 'matched';
          } else {
            // Found tab shows reports of type 'found' OR anything 'resolved'
            return p.type === 'found' || p.status === 'resolved';
          }
        })
        .sort((a, b) => {
          const timeA = a.createdAt?.toMillis?.() || 0;
          const timeB = b.createdAt?.toMillis?.() || 0;
          return timeB - timeA;
        });
      
      setPersons(data);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `persons/${type}`);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [type]);

  return (
    <div className="space-y-8">
      {/* Filters Header */}
      <div className="flex flex-wrap items-center justify-between gap-6 glass-panel p-4 rounded-xl">
        <div className="flex items-center gap-4">
          <div className="flex bg-slate-950 p-1 rounded-lg border border-slate-800">
            <button 
              onClick={() => setViewMode('grid')}
              className={`p-2 rounded transition-all ${viewMode === 'grid' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'}`}
            >
              <Grid size={16} />
            </button>
            <button 
              onClick={() => setViewMode('list')}
              className={`p-2 rounded transition-all ${viewMode === 'list' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'}`}
            >
              <ListIcon size={16} />
            </button>
          </div>
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em]">{persons.length} Cases in System</span>
        </div>

        <div className="flex items-center gap-3">
          <button className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-[10px] font-bold bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-100 transition-all uppercase tracking-widest">
            <Filter size={12} /> Regional Filter
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="aspect-[3/4] bg-slate-950/50 rounded-2xl animate-pulse border border-slate-800" />
          ))}
        </div>
      ) : persons.length > 0 ? (
        <motion.div 
          layout
          className={viewMode === 'grid' 
            ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6" 
            : "flex flex-col gap-4"
          }
        >
          <AnimatePresence>
            {persons.map((person) => (
              <motion.div
                layout
                key={person.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                whileHover={{ y: -4 }}
                className={`glass-panel rounded-2xl overflow-hidden shadow-sm hover:shadow-2xl transition-all group ${
                  viewMode === 'list' ? 'flex items-center h-40' : ''
                }`}
              >
                <div className={viewMode === 'grid' ? "h-56 relative overflow-hidden" : "w-40 h-full relative"}>
                  <img src={person.imageUrl} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#020617] via-transparent to-transparent opacity-60" />
                  <div className="absolute top-3 left-3 flex flex-col gap-2">
                    <span className={`text-[9px] font-mono font-bold uppercase tracking-widest px-2 py-0.5 rounded border backdrop-blur-md ${
                      person.status === 'resolved' 
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400' 
                        : person.status === 'matched'
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-500'
                        : 'border-red-500/40 bg-red-500/10 text-red-400'
                    }`}>
                      {person.status === 'resolved' ? 'FOUND' : person.status === 'matched' ? 'MATCHED' : 'SEARCHING'}
                    </span>
                    {person.sourceType === 'media' && (
                      <span className="text-[7px] font-bold uppercase tracking-[0.2em] bg-indigo-600 text-white px-2 py-0.5 rounded shadow-lg w-fit">
                        NEWS SOURCE
                      </span>
                    )}
                    {person.sourceType === 'social' && (
                      <span className="text-[7px] font-bold uppercase tracking-[0.2em] bg-blue-500 text-white px-2 py-0.5 rounded shadow-lg w-fit">
                        SOCIAL SYNC
                      </span>
                    )}
                  </div>
                  
                  {/* Manual Toggle Icon - Small & subtle as requested */}
                  <button 
                    onClick={(e) => toggleStatus(person, e)}
                    className={`absolute top-3 right-3 p-1.5 rounded-full backdrop-blur-md transition-all border ${
                      person.status === 'resolved'
                        ? 'bg-emerald-500 border-emerald-400 text-white shadow-lg shadow-emerald-500/20'
                        : 'bg-slate-900/40 border-slate-700/50 text-slate-500 hover:text-white hover:border-slate-400'
                    }`}
                    title="Toggle Found Status"
                  >
                    <CheckCircle2 size={12} />
                  </button>
                </div>
                
                <div className="p-5 flex-1 min-w-0">
                  <div className="flex items-center gap-2 text-[9px] font-mono text-indigo-400 uppercase tracking-widest mb-2 bg-indigo-500/5 px-3 py-1 rounded-lg border border-indigo-500/20 w-fit">
                    <Timer size={12} className={person.status !== 'resolved' ? "animate-pulse" : ""} />
                    <span>
                      {person.status === 'resolved' ? 'Case resolved in ' : 'Missing for '}
                      <CaseTimer 
                        createdAt={person.createdAt} 
                        status={person.status} 
                        resolvedAt={person.updatedAt}
                        variant="detailed" 
                      />
                    </span>
                  </div>
                  <h4 className="text-lg font-bold mb-1 truncate group-hover:text-indigo-400 transition-colors uppercase tracking-tight">
                    {person.name || 'Unknown Subject'}
                  </h4>
                  <div className="flex items-center gap-3 text-[10px] text-slate-500 mb-4 font-bold uppercase tracking-widest">
                    <span className="px-2 py-0.5 bg-slate-900 rounded border border-slate-800">{person.age}y</span>
                    <span className="px-2 py-0.5 bg-slate-900 rounded border border-slate-800">{person.gender}</span>
                  </div>
                  
                  <div className="flex items-center gap-2 text-[10px] font-medium text-slate-400">
                    <Locate size={12} className="text-indigo-400" />
                    <span className="truncate italic">Last Reported: {person.lastSeenLocation}</span>
                  </div>

                  <button 
                    onClick={() => setSelectedPerson(person)}
                    className="mt-5 w-full py-2.5 rounded-lg border border-slate-800 bg-slate-950/50 text-[9px] font-black uppercase tracking-[0.2em] hover:bg-indigo-600 hover:text-white hover:border-indigo-600 transition-all duration-300"
                  >
                    VIEW EVIDENCE FILE
                  </button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>
      ) : (
        <div className="flex flex-col items-center justify-center py-32 glass-panel rounded-[2rem] border-dashed border-slate-800">
          <Search size={48} className="text-slate-800 mb-4" />
          <h3 className="text-base font-bold text-slate-600 tracking-tight">No Archive Records</h3>
          <p className="text-slate-700 text-xs mt-1">System ready for new entry upload.</p>
        </div>
      )}

      {/* Evidence Modal */}
      <AnimatePresence>
        {selectedPerson && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedPerson(null)}
              className="absolute inset-0 bg-[#020617]/90 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-2xl bg-[#0f172a] border border-slate-800 rounded-[2.5rem] shadow-2xl overflow-hidden"
            >
              <div className="p-8 md:p-10 space-y-8">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-2xl font-black italic uppercase tracking-tight text-white mb-1">
                      Evidence <span className="text-indigo-400">File</span>
                    </h3>
                    <p className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">Case ID: {selectedPerson.id?.slice(-8)}</p>
                  </div>
                  <button 
                    onClick={() => setSelectedPerson(null)}
                    className="p-3 bg-slate-900 border border-slate-800 rounded-2xl text-slate-400 hover:text-white transition-colors"
                  >
                    <X size={20} />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="aspect-square bg-slate-950 rounded-3xl overflow-hidden border border-slate-800 relative group">
                    <img src={selectedPerson.imageUrl} className="w-full h-full object-cover grayscale-[0.5] group-hover:grayscale-0 transition-all duration-700" alt={selectedPerson.name} />
                    <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-slate-950 to-transparent">
                      <div className="flex items-center gap-2 text-[10px] font-bold text-white uppercase tracking-widest px-3 py-1.5 bg-indigo-600 rounded-lg w-fit">
                        <Locate size={12} />
                        Identity Confirmed
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-6">
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 text-[9px] font-mono text-indigo-400 uppercase tracking-widest">
                        <ShieldCheck size={14} />
                        Resolution Status
                      </div>
                      <div className={`p-4 rounded-2xl border ${
                        selectedPerson.status === 'resolved' 
                        ? 'bg-emerald-500/5 border-emerald-500/20 text-emerald-400' 
                        : 'bg-indigo-500/5 border-indigo-500/20 text-indigo-400'
                      }`}>
                        <p className="text-xs font-bold leading-relaxed uppercase tracking-tight">
                          {selectedPerson.status === 'resolved' 
                            ? 'The subject has been successfully located and verified by community members.' 
                            : 'Case active. All regional systems are currently scanning for identification.'}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="flex items-center gap-2 text-[9px] font-mono text-slate-500 uppercase tracking-widest">
                        <ExternalLink size={14} />
                        Digital Footprint
                      </div>
                      {selectedPerson.sourceUrl ? (
                        <a 
                          href={selectedPerson.sourceUrl} 
                          target="_blank" 
                          rel="no-referrer"
                          className="flex items-center justify-between p-4 bg-slate-900/50 border border-slate-800 rounded-2xl hover:border-indigo-500/50 transition-all group"
                        >
                          <div className="flex flex-col gap-1">
                            <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">Social Verification</span>
                            <span className="text-[10px] text-slate-500 truncate max-w-[150px]">{selectedPerson.sourceUrl.split('/')[2]}</span>
                          </div>
                          <ExternalLink size={16} className="text-slate-600 group-hover:text-indigo-400" />
                        </a>
                      ) : (
                        <div className="p-4 bg-slate-900/50 border border-dashed border-slate-800 rounded-2xl flex items-center justify-center">
                          <span className="text-[10px] font-bold text-slate-600 uppercase tracking-[0.2em]">Manual Entry System</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="bg-slate-950 p-6 md:p-8 rounded-[2rem] border border-slate-800 space-y-4">
                  <div className="flex items-center gap-2 text-[9px] font-mono text-indigo-400 uppercase tracking-widest">
                    <Calendar size={14} />
                    Detailed Findings Report
                  </div>
                  <div className="text-sm font-medium text-slate-300 leading-relaxed italic opacity-80">
                    {selectedPerson.aiAnalysis || selectedPerson.description}
                  </div>
                </div>

                <div className="flex gap-4">
                  <button 
                    onClick={() => setSelectedPerson(null)}
                    className="flex-1 py-4 bg-indigo-600 text-white rounded-2xl text-[10px] font-black uppercase tracking-[0.3em] hover:bg-indigo-500 transition-all shadow-xl shadow-indigo-900/20"
                  >
                    Close Secure File
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
