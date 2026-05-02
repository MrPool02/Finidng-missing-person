import React, { useState, useEffect } from 'react';
import { collection, query, where, orderBy, getDocs, doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { Match, Person } from '../types';
import { 
  AlertCircle, 
  CheckCircle, 
  ArrowRight, 
  Clock, 
  ShieldCheck, 
  ChevronRight,
  MessageSquare,
  Phone
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export default function MatchesView() {
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);

  useEffect(() => {
    async function fetchMatches() {
      try {
        const q = query(
          collection(db, 'matches'), 
          where('status', '==', 'pending'), 
          orderBy('createdAt', 'desc')
        );
        const snapshot = await getDocs(q);
        
        const matchData = await Promise.all(snapshot.docs.map(async (matchDoc) => {
          const data = matchDoc.data() as Match;
          
          // Hydrate person data
          const missingRef = doc(db, 'persons', data.missingPersonId);
          const foundRef = doc(db, 'persons', data.foundPersonId);
          
          const [missingSnap, foundSnap] = await Promise.all([
            getDoc(missingRef),
            getDoc(foundRef)
          ]);
          
          return {
            id: matchDoc.id,
            ...data,
            missingPerson: { id: missingSnap.id, ...missingSnap.data() } as Person,
            foundPerson: { id: foundSnap.id, ...foundSnap.data() } as Person
          };
        }));
        
        setMatches(matchData);
      } catch (err) {
        console.error("Match fetch error:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchMatches();
  }, []);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-40">
        <div className="w-16 h-16 border-4 border-orange-600 border-t-transparent rounded-full animate-spin" />
        <p className="mt-6 text-black/40 font-mono text-xs uppercase tracking-widest">Scanning facial profiles...</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      {/* Matches List */}
      <div className="lg:col-span-1 space-y-4">
        <div className="glass-panel p-6 rounded-2xl border border-slate-800 sticky top-24">
          <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 mb-6 flex items-center gap-2 border-b border-slate-800 pb-4">
            <AlertCircle size={14} className="text-amber-500" />
            Active Alerts ({matches.length})
          </h3>
          
          <div className="space-y-3 overflow-y-auto max-h-[calc(100vh-320px)] pr-2 custom-scrollbar">
            {matches.length > 0 ? (
              matches.map((match) => (
                <button
                  key={match.id}
                  onClick={() => setSelectedMatch(match)}
                  className={`w-full p-4 rounded-xl text-left border transition-all flex items-center gap-4 group ${
                    selectedMatch?.id === match.id 
                    ? 'border-indigo-600 bg-indigo-600/10 shadow-[0_0_20px_rgba(79,70,229,0.2)] scale-[1.02]' 
                    : 'border-slate-800 bg-slate-950/40 hover:border-slate-700'
                  }`}
                >
                  <div className="relative shrink-0">
                    <img 
                      src={match.missingPerson?.imageUrl} 
                      className="w-10 h-10 rounded-full object-cover border border-slate-700 shadow-sm"
                    />
                    <img 
                      src={match.foundPerson?.imageUrl} 
                      className="w-10 h-10 rounded-full object-cover border border-slate-700 shadow-sm absolute -right-3 top-0"
                    />
                  </div>
                  <div className="flex-1 ml-3 overflow-hidden">
                    <p className="text-xs font-bold truncate">{match.missingPerson?.name || 'Anonymous'}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <div className="px-2 py-0.5 bg-emerald-500/10 text-emerald-400 text-[9px] font-bold rounded border border-emerald-500/20">
                        {Math.round(match.confidenceScore * 100)}% RELIABILITY
                      </div>
                    </div>
                  </div>
                  <ChevronRight size={14} className={selectedMatch?.id === match.id ? 'text-indigo-400' : 'text-slate-800'} />
                </button>
              ))
            ) : (
              <div className="text-center py-12 text-slate-700">
                <p className="text-[10px] uppercase tracking-widest font-bold">No Alerts Detected</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Match Detail Pane */}
      <div className="lg:col-span-2">
        <AnimatePresence mode="wait">
          {selectedMatch ? (
            <motion.div
              key={selectedMatch.id}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="glass-panel rounded-[2rem] border border-slate-800 shadow-2xl overflow-hidden"
            >
              <div className="bg-slate-950 p-8 border-b border-slate-800 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-600/10 blur-[100px] rounded-full" />
                <div className="relative z-10">
                  <div className="flex items-center justify-between mb-8">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-indigo-600/20 text-indigo-400 rounded-lg border border-indigo-500/20">
                        <ShieldCheck size={18} />
                      </div>
                      <span className="text-[9px] font-mono uppercase tracking-[0.3em] text-slate-500">Neural Verification In-Progress</span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">{selectedMatch.createdAt.toDate().toLocaleString()}</span>
                  </div>
                  
                  <h2 className="text-3xl font-bold mb-6 italic tracking-tight">Identity <span className="text-indigo-400">Conflict Check</span></h2>
                  <div className="flex items-center gap-6">
                    <div className="flex -space-x-3">
                      <img src={selectedMatch.missingPerson?.imageUrl} className="w-20 h-20 rounded-2xl border-2 border-slate-800 object-cover shadow-2xl" />
                      <div className="w-20 h-20 rounded-2xl border-2 border-slate-800 bg-slate-900 flex items-center justify-center text-indigo-400 font-bold text-xl backdrop-blur-xl">⇔</div>
                      <img src={selectedMatch.foundPerson?.imageUrl} className="w-20 h-20 rounded-2xl border-2 border-slate-800 object-cover shadow-2xl" />
                    </div>
                    <div>
                      <p className="text-3xl font-mono font-bold text-emerald-400">{Math.round(selectedMatch.confidenceScore * 100)}%</p>
                      <p className="text-slate-500 text-[10px] uppercase tracking-[0.25em] font-bold">Feature Vector Confidence</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-8 space-y-8">
                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <p className="text-[10px] font-mono text-slate-500 uppercase tracking-[0.2em]">Source Record: Missing</p>
                    <div className="bg-slate-950/40 p-5 rounded-2xl border border-slate-800">
                      <p className="text-base font-bold mb-1 text-slate-100">{selectedMatch.missingPerson?.name || 'Unknown'}</p>
                      <p className="text-xs text-slate-500 mb-3 font-bold uppercase tracking-widest">{selectedMatch.missingPerson?.age}Y • {selectedMatch.missingPerson?.gender}</p>
                      <p className="text-xs text-slate-400 leading-relaxed italic border-t border-slate-800/50 pt-3 opacity-60">"{selectedMatch.missingPerson?.description}"</p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <p className="text-[10px] font-mono text-slate-500 uppercase tracking-[0.2em]">Inference Record: Observed</p>
                    <div className="bg-slate-950/40 p-5 rounded-2xl border border-slate-800">
                      <p className="text-base font-bold mb-1 text-slate-100">{selectedMatch.foundPerson?.name || 'Anonymous individual'}</p>
                      <p className="text-xs text-slate-500 mb-3 font-bold uppercase tracking-widest">{selectedMatch.foundPerson?.age}Y • {selectedMatch.foundPerson?.gender}</p>
                      <p className="text-xs text-slate-400 leading-relaxed italic border-t border-slate-800/50 pt-3 opacity-60">"{selectedMatch.foundPerson?.description}"</p>
                    </div>
                  </div>
                </div>

                <div className="bg-emerald-500/5 border border-emerald-500/20 p-6 rounded-2xl relative overflow-hidden group">
                  <div className="absolute top-0 right-0 p-2 opacity-10 group-hover:opacity-30 transition-opacity">
                    <CheckCircle size={40} className="text-emerald-500" />
                  </div>
                  <div className="flex items-start gap-4 relative z-10">
                    <div className="w-8 h-8 rounded-lg bg-emerald-500/20 flex items-center justify-center text-emerald-400 border border-emerald-500/20">
                      <CheckCircle size={16} />
                    </div>
                    <div>
                      <h4 className="text-[10px] font-black text-emerald-400 mb-2 uppercase tracking-[0.2em]">Vision AI Diagnostic</h4>
                      <p className="text-slate-300 text-xs leading-relaxed font-medium">{selectedMatch.aiAnalysis}</p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 pt-4 border-t border-slate-800/50">
                  <button className="flex-1 bg-indigo-600 text-white py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-indigo-500 transition-all shadow-xl shadow-indigo-900/40 group">
                    <Phone size={18} className="group-hover:rotate-12 transition-transform" />
                    CONTACT COMMUNITY DESK
                  </button>
                  <button className="flex-1 border border-slate-800 bg-slate-950/50 text-slate-400 py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-slate-800 hover:text-slate-200 transition-all group">
                    <MessageSquare size={18} />
                    NOTIFY CONTRIBUTORS
                  </button>
                </div>
              </div>
            </motion.div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center border-4 border-dashed border-slate-800 rounded-[3rem] text-slate-700 py-40">
              <AlertCircle size={64} className="mb-6 opacity-10" />
              <p className="text-base font-bold italic tracking-tight">Select notification to inspect vector data</p>
              <p className="text-[10px] mt-2 uppercase tracking-widest font-medium opacity-50">Identity validation required prior to case resolution</p>
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
