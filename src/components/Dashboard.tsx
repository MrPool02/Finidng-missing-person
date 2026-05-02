import React, { useState, useEffect } from 'react';
import { collection, query, orderBy, limit, onSnapshot, where } from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import { Person } from '../types';
import { Users, Camera, AlertTriangle, ArrowUpRight, Locate, Clock, Timer, Loader2 } from 'lucide-react';
import { motion } from 'motion/react';
import CaseTimer from './CaseTimer';

interface DashboardProps {
  onNavigate: (tab: string) => void;
}

export default function Dashboard({ onNavigate }: DashboardProps) {
  const [stats, setStats] = useState({ missing: 0, found: 0, matches: 0 });
  const [recentReports, setRecentReports] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const personsRef = collection(db, 'persons');
    const matchesRef = collection(db, 'matches');

    // Real-time listener for stats via a single collection watch
    const unsubStats = onSnapshot(personsRef, (snap) => {
      let missingCount = 0;
      let foundCount = 0;
      const statusCounts = { active: 0, matched: 0, resolved: 0 };
      
      snap.docs.forEach(doc => {
        const data = doc.data();
        const type = data.type;
        const status = data.status;

        // Alignment with Missing Tab logic
        if (type === 'missing' && (status === 'active' || status === 'matched')) {
          missingCount++;
        }
        
        // Alignment with Found Tab logic
        if (type === 'found' || status === 'resolved') {
          foundCount++;
        }

        if (status === 'resolved') statusCounts.resolved++;
        if (status === 'active') statusCounts.active++;
        if (status === 'matched') statusCounts.matched++;
      });
      
      setStats(prev => ({ 
        ...prev, 
        missing: missingCount, 
        found: foundCount
      }));
      setStatusSummary(statusCounts);
    }, (error) => handleFirestoreError(error, OperationType.GET, 'persons/stats'));

    // Real-time listener for matches count
    const unsubMatches = onSnapshot(matchesRef, (snap) => {
      setStats(prev => ({ ...prev, matches: snap.size }));
    }, (error) => handleFirestoreError(error, OperationType.GET, 'matches'));

    // Real-time listener for recent reports
    const qRecent = query(personsRef, orderBy('createdAt', 'desc'), limit(5));
    const unsubRecent = onSnapshot(qRecent, (snap) => {
      const recent = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Person));
      setRecentReports(recent);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'persons/recent');
      setLoading(false);
    });

    // Real-time listener for media-sourced reports
    const qMedia = query(personsRef, where('sourceType', 'in', ['media', 'social']), orderBy('createdAt', 'desc'), limit(10));
    const unsubMedia = onSnapshot(qMedia, (snap) => {
      const mediaItems = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Person));
      setMediaPulse(mediaItems);
    }, (error) => handleFirestoreError(error, OperationType.GET, 'persons/media'));

    return () => {
      unsubStats();
      unsubMatches();
      unsubRecent();
      unsubMedia();
    };
  }, []);

  const [mediaPulse, setMediaPulse] = useState<Person[]>([]);
  const [statusSummary, setStatusSummary] = useState({ active: 0, matched: 0, resolved: 0 });

  const statCards = [
    { label: 'Active Missing', value: stats.missing, icon: Users, color: 'text-indigo-400', bg: 'bg-indigo-600/10' },
    { label: 'Individuals Found', value: stats.found, icon: Camera, color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
    { label: 'Potential Matches', value: stats.matches, icon: AlertTriangle, color: 'text-amber-500', bg: 'bg-amber-500/10' },
  ];

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'border-red-500/30 text-red-400 bg-red-500/5';
      case 'matched': return 'border-amber-500/30 text-amber-500 bg-amber-500/5';
      case 'resolved': return 'border-emerald-500/30 text-emerald-400 bg-emerald-500/5';
      default: return 'border-slate-500/30 text-slate-400 bg-slate-500/5';
    }
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Community Status Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3 grid grid-cols-1 md:grid-cols-3 gap-6">
          {statCards.map((card, i) => (
            <motion.div 
              key={card.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              className="glass-panel p-6 rounded-2xl relative overflow-hidden group hover:border-indigo-500/50 transition-all duration-500"
            >
              <div className={`w-10 h-10 ${card.bg} rounded-lg flex items-center justify-center mb-4 group-hover:scale-110 transition-transform`}>
                <card.icon className={card.color} size={20} />
              </div>
              <p className="text-slate-500 text-[10px] uppercase tracking-[0.2em] mb-1 font-bold">{card.label}</p>
              <h3 className="text-3xl font-bold tracking-tight">{card.value}</h3>
              <div className="absolute -right-4 -bottom-4 w-24 h-24 bg-white/5 blur-3xl rounded-full group-hover:bg-indigo-500/10 transition-colors" />
            </motion.div>
          ))}
        </div>

        <motion.div 
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="glass-panel p-6 rounded-2xl border-indigo-500/20 bg-indigo-500/5"
        >
          <div className="flex items-center gap-2 mb-4">
            <div className="w-2 h-2 bg-indigo-500 rounded-full animate-pulse" />
            <h4 className="text-[10px] font-mono text-indigo-400 uppercase tracking-widest font-bold">Inference Breakdown</h4>
          </div>
          <div className="space-y-3">
            {[
              { label: 'Searching', value: statusSummary.active, color: 'bg-red-500' },
              { label: 'Matched', value: statusSummary.matched, color: 'bg-amber-400' },
              { label: 'Found', value: statusSummary.resolved, color: 'bg-emerald-400' },
            ].map(item => (
              <div key={item.label} className="space-y-1.5">
                <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <span>{item.label}</span>
                  <span>{Math.round((item.value / (stats.missing || 1)) * 100)}%</span>
                </div>
                <div className="h-1 w-full bg-slate-800 rounded-full overflow-hidden">
                  <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: `${(item.value / (stats.missing || 1)) * 100}%` }}
                    className={`h-full ${item.color}`}
                  />
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Recent Cases */}
        <div className="glass-panel p-6 rounded-2xl flex flex-col">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-base font-bold italic tracking-tight underline decoration-indigo-500/30 decoration-2 underline-offset-4">Identity <span className="text-indigo-400">Verification Hub</span></h3>
            <button 
              onClick={() => onNavigate('missing')}
              className="text-[10px] font-bold text-indigo-400 hover:text-indigo-300 flex items-center gap-1 group tracking-[0.2em]"
            >
              FULL ARCHIVE <ArrowUpRight size={14} className="group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </button>
          </div>
          
          <div className="space-y-3 flex-1 overflow-y-auto max-h-[400px] pr-2 custom-scrollbar">
            {loading ? (
              <div className="animate-pulse space-y-3">
                {[1, 2, 3].map(i => <div key={i} className="h-20 bg-white/5 rounded-xl" />)}
              </div>
            ) : recentReports.length > 0 ? (
              recentReports.map((person) => (
                <div key={person.id} className="flex gap-4 p-4 rounded-xl bg-slate-950/40 border border-slate-800/50 hover:border-indigo-500/20 transition-all hover:bg-slate-900/60 group">
                  <div className="relative">
                    <img src={person.imageUrl} className="w-14 h-14 rounded-xl object-cover bg-slate-800 border border-slate-700 group-hover:border-indigo-500/50 transition-colors" />
                    <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-slate-950 rounded-full flex items-center justify-center border border-slate-800">
                      <div className={`w-2 h-2 rounded-full ${person.status === 'resolved' ? 'bg-emerald-500' : person.status === 'matched' ? 'bg-amber-500' : 'bg-red-500'} animate-pulse`} />
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex gap-2">
                        <span className={`text-[8px] uppercase font-bold px-2 py-0.5 rounded border ${person.type === 'missing' ? 'border-indigo-500/30 text-indigo-400 bg-indigo-500/5' : 'border-amber-500/30 text-amber-500 bg-amber-500/5'}`}>
                          {person.type}
                        </span>
                        <span className={`text-[8px] uppercase font-bold px-2 py-0.5 rounded border ${getStatusColor(person.status)}`}>
                          {person.status === 'active' ? 'Searching' : person.status === 'resolved' ? 'Found' : person.status}
                        </span>
                      </div>
                      <span className="text-[8px] text-indigo-400 font-mono italic flex items-center gap-1 bg-indigo-500/5 px-2 py-0.5 rounded border border-indigo-500/20">
                        <Timer size={10} className={person.status !== 'resolved' ? "animate-pulse" : ""} />
                        <CaseTimer 
                          createdAt={person.createdAt} 
                          status={person.status} 
                          resolvedAt={person.updatedAt} 
                        />
                      </span>
                    </div>
                    <p className="text-sm font-bold truncate tracking-tight">{person.name || 'Anonymous'}</p>
                    <div className="flex items-center gap-4 text-[10px] text-slate-500 mt-1 uppercase tracking-widest font-mono">
                      <span className="flex items-center gap-1.5"><Locate size={12} className="text-indigo-400" /> {person.lastSeenLocation}</span>
                      <span className="flex items-center gap-1.5"><Clock size={12} className="text-indigo-400" /> {person.age} YEARS</span>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-12 text-slate-600">
                <Users size={40} className="mx-auto mb-3 opacity-20" />
                <p className="text-xs uppercase tracking-widest font-bold">No Records Found</p>
              </div>
            )}
          </div>
        </div>

        {/* Community Intelligence Section */}
        <div className="glass-panel p-6 rounded-2xl flex flex-col relative overflow-hidden border-indigo-500/10">
          <div className="relative z-10 h-full flex flex-col">
            <h3 className="text-base font-bold mb-1 italic tracking-tight">Community AI <span className="text-indigo-400">Guardian</span></h3>
            <p className="text-slate-500 text-xs mb-8">Neural network sync active across community-sourced databases.</p>
            
            <div className="flex-1 flex flex-col justify-center space-y-6">
              <div className="flex items-center gap-3">
                <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse status-pulse" />
                <span className="text-[10px] font-mono text-emerald-500 uppercase tracking-widest">Scanning Global Face Vectors</span>
              </div>
              
              <div className="bg-slate-950/40 p-5 rounded-xl border border-slate-800">
                <p className="text-[9px] font-mono text-slate-500 uppercase mb-3 tracking-widest">Active Inference Queue</p>
                <div className="space-y-2">
                  <div className="h-1 w-full bg-slate-800 rounded-full overflow-hidden">
                    <motion.div 
                      animate={{ x: ['-100%', '100%'] }}
                      transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
                      className="h-full w-1/4 bg-indigo-500"
                    />
                  </div>
                  <p className="text-[10px] text-slate-400 font-medium">Processing case batch #992-ALPHA...</p>
                </div>
              </div>

              <button 
                onClick={() => onNavigate('scan')}
                className="w-full bg-slate-900 border border-slate-800 hover:border-indigo-600/50 text-indigo-400 p-3 rounded-xl text-[10px] font-black uppercase tracking-[0.3em] transition-all transform active:scale-[0.98] shadow-lg flex items-center justify-center gap-2"
              >
                <div className="w-2 h-2 bg-indigo-500 rounded-full animate-pulse" />
                Open Live Scanner
              </button>

              <button 
                onClick={() => onNavigate('report')}
                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white p-3 rounded-xl text-sm font-bold transition-all transform active:scale-[0.98] shadow-xl shadow-indigo-900/40"
              >
                REPORT NEW CASE
              </button>
            </div>
          </div>
          
          {/* Visual Accents */}
          <div className="absolute -bottom-20 -right-20 w-64 h-64 bg-indigo-600/10 blur-[100px] rounded-full" />
          <div className="absolute -top-10 -left-10 w-40 h-40 bg-emerald-500/5 blur-[80px] rounded-full" />
        </div>
      </div>

      {/* Media Pulse Section */}
      <div className="glass-panel p-6 rounded-2xl">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-base font-bold italic tracking-tight uppercase">Neural <span className="text-indigo-400">Media Pulse</span></h3>
          <span className="text-[10px] text-slate-500 font-mono tracking-widest">REAL-TIME WEB TRAVERSAL ACTIVE</span>
        </div>
        
        <div className="flex gap-4 overflow-x-auto pb-4 custom-scrollbar">
          {mediaPulse.length > 0 ? (
            mediaPulse.map((item) => (
              <div 
                key={item.id} 
                className="shrink-0 w-64 glass-panel p-4 rounded-xl border border-slate-800 hover:border-indigo-500/30 transition-colors group cursor-pointer"
              >
                <div className="relative h-32 rounded-lg overflow-hidden mb-3">
                  <img src={item.imageUrl} className="w-full h-full object-cover transition-transform group-hover:scale-105" />
                  <div className="absolute top-2 left-2 bg-indigo-600 text-white text-[8px] font-black px-1.5 py-0.5 rounded tracking-widest uppercase">
                    {item.sourceType}
                  </div>
                </div>
                <h4 className="text-sm font-bold truncate mb-1">{item.name || 'Unknown Object'}</h4>
                <p className="text-[10px] text-slate-500 line-clamp-2 italic mb-3 opacity-60">
                  {item.description}
                </p>
                {item.sourceUrl && (
                  <a 
                    href={item.sourceUrl} 
                    target="_blank" 
                    rel="noreferrer"
                    className="text-[9px] text-indigo-400 hover:underline font-mono uppercase tracking-widest flex items-center gap-1"
                  >
                    Source Link <ArrowUpRight size={10} />
                  </a>
                )}
              </div>
            ))
          ) : (
            <div className="w-full text-center py-12 text-slate-700 bg-slate-950/20 rounded-xl border border-dashed border-slate-800">
              <p className="text-xs uppercase tracking-widest font-bold">No Neural Sourced Records Detected</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
