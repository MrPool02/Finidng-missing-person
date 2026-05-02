import React, { useState, useEffect } from 'react';
import { 
  Plus, 
  Search, 
  AlertCircle, 
  MapPin, 
  Calendar, 
  User, 
  Menu, 
  X,
  LayoutDashboard,
  Users,
  FileText,
  Bell,
  LogOut,
  Camera,
  ShieldCheck,
  ChevronRight,
  Scan
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { auth, signInWithGoogle, db } from './firebase';
import { onAuthStateChanged, signOut, User as FirebaseUser } from 'firebase/auth';
import Dashboard from './components/Dashboard';
import PersonGallery from './components/PersonGallery';
import ReportForm from './components/ReportForm';
import MatchesView from './components/MatchesView';
import SimulationManager from './components/SimulationManager';
import LiveScanner from './components/LiveScanner';
import { Database } from 'lucide-react';

export default function App() {
  const [user, setUser] = useState<FirebaseUser | null>(auth.currentUser);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
    });
    return unsubscribe;
  }, []);

  const handleLogin = async () => {
    try {
      const { user: loggedInUser } = await signInWithGoogle();
      setUser(loggedInUser);
    } catch (error: any) {
      if (error.code === 'auth/popup-closed-by-user') {
        console.log("User closed the login popup.");
      } else {
        console.error("Login failed:", error);
      }
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setActiveTab('dashboard');
  };

  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'missing', label: 'Missing Records', icon: Users },
    { id: 'found', label: 'Found Individuals', icon: Camera },
    { id: 'scan', label: 'Live Scanner', icon: Scan },
    { id: 'matches', label: 'Active Alerts', icon: AlertCircle, badge: 2 },
    { id: 'report', label: 'New Upload', icon: FileText, primary: true },
  ];

  return (
    <div className="min-h-screen bg-[#020617] text-[#f8fafc] font-sans selection:bg-indigo-500/30">
      <SimulationManager />
      {/* Sidebar */}
      <motion.aside 
        initial={false}
        animate={{ width: isSidebarOpen ? 260 : 80 }}
        className="fixed left-0 top-0 h-full bg-[#030712] z-50 overflow-hidden border-r border-slate-800"
      >
        <div className="p-6 flex items-center justify-between h-16 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-indigo-600 rounded flex items-center justify-center font-bold text-lg text-white">
              M
            </div>
            {isSidebarOpen && (
              <span className="font-bold text-sm tracking-tight uppercase">
                MISSING PERSON <span className="text-indigo-400 font-normal">IDENTIFIER</span>
              </span>
            )}
          </div>
          <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="lg:hidden text-slate-500">
            <X size={20} />
          </button>
        </div>

        <nav className="mt-6 px-3 space-y-1">
          {menuItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 p-3 rounded-lg transition-all relative ${
                activeTab === item.id 
                  ? 'bg-indigo-600/10 text-indigo-400 font-medium' 
                  : 'hover:bg-slate-900 text-slate-400 hover:text-slate-100'
              }`}
            >
              <item.icon size={20} />
              {isSidebarOpen && <span className="text-sm">{item.label}</span>}
              {isSidebarOpen && item.badge && (
                <span className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 bg-red-500 text-white text-[10px] flex items-center justify-center rounded-full">
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="absolute bottom-6 left-0 w-full px-3">
          <div className="border-t border-slate-800 pt-6">
            {user ? (
              <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-900 border border-slate-800">
                <img 
                  src={user.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.uid}`} 
                  className="w-10 h-10 rounded-full border border-slate-700"
                  alt="Avatar"
                />
                {isSidebarOpen && (
                  <div className="flex-1 overflow-hidden">
                    <p className="text-xs font-semibold truncate">{user.displayName || user.email}</p>
                    <button onClick={handleLogout} className="text-[10px] uppercase tracking-widest text-slate-500 hover:text-indigo-400 block mt-0.5">Sign Out</button>
                  </div>
                )}
              </div>
            ) : (
              <button 
                onClick={handleLogin}
                className="w-full flex items-center gap-3 bg-indigo-600 hover:bg-indigo-500 p-3 rounded-xl transition-all shadow-lg text-white"
              >
                <User size={20} />
                {isSidebarOpen && <span className="font-bold text-sm">Community Contributor Sync</span>}
              </button>
            )}
          </div>
        </div>
      </motion.aside>

      {/* Main Content */}
      <main className={`transition-all duration-300 ${isSidebarOpen ? 'pl-[260px]' : 'pl-[80px]'}`}>
        <header className="sticky top-0 bg-[#030712]/80 backdrop-blur-md z-40 border-b border-slate-800 px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <h1 className="text-base font-semibold tracking-tight uppercase">
              {activeTab.replace('-', ' ')}
            </h1>
            <div className="hidden md:flex items-center gap-2 px-3 py-1 bg-slate-900 rounded-full border border-slate-700">
              <span className="w-2 h-2 bg-emerald-500 rounded-full status-pulse"></span>
              <span className="text-[10px] text-slate-400 uppercase tracking-widest">LIVE FEED: ACTIVE</span>
            </div>
          </div>
          
          <div className="flex items-center gap-6">
            <div className="hidden md:flex bg-slate-900 border border-slate-800 p-1.5 rounded-lg px-3 items-center gap-2">
              <Search size={14} className="text-slate-500" />
              <input 
                type="text" 
                placeholder="Global Search..." 
                className="bg-transparent border-none outline-none text-xs placeholder:text-slate-600 w-40"
              />
            </div>
            <button className="relative text-slate-400 hover:text-white transition-colors">
              <Bell size={20} />
              <span className="absolute -top-1 -right-1 w-2 h-2 bg-indigo-500 rounded-full border-2 border-[#030712]"></span>
            </button>
          </div>
        </header>

        <section className="p-8 bg-slate-900/50 min-h-[calc(100vh-64px-32px)]">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {activeTab === 'dashboard' && <Dashboard onNavigate={setActiveTab} />}
              {activeTab === 'missing' && <PersonGallery type="missing" />}
              {activeTab === 'found' && <PersonGallery type="found" />}
              {activeTab === 'scan' && <LiveScanner />}
              {activeTab === 'matches' && <MatchesView />}
              {activeTab === 'report' && <ReportForm onSuccess={() => setActiveTab('missing')} />}
            </motion.div>
          </AnimatePresence>
        </section>

        <footer className="h-8 bg-[#030712] border-t border-slate-800 px-8 flex items-center justify-between text-[10px] tracking-widest text-slate-500">
          <div className="flex gap-4 items-center">
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
              DATABASE SYNCED
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
              AI CLUSTER ACTIVE
            </div>
          </div>
          <div>CROWD-SOURCED PUBLIC OSINT CHANNEL: DRISHTI-COMMUNITY-v2</div>
        </footer>
      </main>
    </div>
  );
}
