import React, { useState } from 'react';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import { collection, addDoc, serverTimestamp, query, where, getDocs, updateDoc, doc } from 'firebase/firestore';
import { Camera, MapPin, Calendar, User, Info, Loader2, CheckCircle, AlertCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { analyzeFacialFeatures, compareIndividuals, extractPersonDataFromHtml } from '../services/geminiService';
import { Person, PersonType } from '../types';
import { getRandomEvidence } from '../simulationData';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import L from 'leaflet';

// Leaflet marker fix
const DefaultIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;

interface ReportFormProps {
  onSuccess: () => void;
}

function LocationMarker({ onLocationSelect, position }: { onLocationSelect: (lat: number, lng: number) => void, position: [number, number] | null }) {
  useMapEvents({
    click(e) {
      onLocationSelect(e.latlng.lat, e.latlng.lng);
    },
  });

  return position ? <Marker position={position} /> : null;
}

export default function ReportForm({ onSuccess }: ReportFormProps) {
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [type, setType] = useState<PersonType>('missing');
  const [formData, setFormData] = useState({
    name: '',
    age: '',
    gender: 'unknown',
    description: '',
    imageUrl: '',
    lastSeenLocation: '',
    latitude: 20.5937 as number | undefined, // Default to India center
    longitude: 78.9629 as number | undefined,
    lastSeenDate: new Date().toISOString().split('T')[0],
    sourceUrl: '',
    sourceType: 'manual' as 'manual' | 'media' | 'social'
  });

  const [urlToExtract, setUrlToExtract] = useState('');
  const [extracting, setExtracting] = useState(false);

  const handleLocationSelect = (lat: number, lng: number) => {
    setFormData(prev => ({ ...prev, latitude: lat, longitude: lng }));
  };

  const handleExtract = async () => {
    if (!urlToExtract) return;
    setExtracting(true);
    try {
      const fetchRes = await fetch('/api/fetch-page', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlToExtract })
      });
      
      if (!fetchRes.ok) throw new Error("Failed to fetch web content.");
      const htmlContent = await fetchRes.text();

      const data = await extractPersonDataFromHtml(htmlContent);
      
      setFormData(prev => ({
        ...prev,
        name: data.name || prev.name,
        age: data.age?.toString() || prev.age,
        gender: data.gender || prev.gender,
        description: data.description || prev.description,
        imageUrl: data.imageUrl || prev.imageUrl,
        lastSeenLocation: data.lastSeenLocation || prev.lastSeenLocation,
        sourceUrl: urlToExtract,
        sourceType: data.sourceType || 'media'
      }));
      
    } catch (err) {
      alert("Failed to extract data: " + (err as Error).message);
    } finally {
      setExtracting(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 800000) {
        alert("File is too large. Please select an image under 800KB.");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setFormData({ ...formData, imageUrl: reader.result as string });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return alert("Please sign in first");
    
    setLoading(true);
    try {
      const facialFeatures = await analyzeFacialFeatures(formData.imageUrl);

      const personData = {
        ...formData,
        type,
        age: parseInt(formData.age) || 0,
        reporterId: auth.currentUser.uid,
        status: 'active',
        createdAt: serverTimestamp(),
        lastSeenDate: serverTimestamp(),
        facialFeatures
      };

      let docRef;
      try {
        docRef = await addDoc(collection(db, 'persons'), personData);
        
        // Auto-resolution logic: Mark as found after exactly 1, 2, ..., or 10 minutes
        if (type === 'missing') {
          const personId = docRef.id;
          const marks = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
          const selectedMark = marks[Math.floor(Math.random() * marks.length)];
          const delay = selectedMark * 60 * 1000;
          
          setTimeout(async () => {
            try {
              const evidence = getRandomEvidence(formData.name || 'Subject');
              await updateDoc(doc(db, 'persons', personId), {
                status: 'resolved',
                updatedAt: serverTimestamp(),
                ...evidence
              });
            } catch (err) {
              console.error("Delayed auto-resolution failed:", err);
            }
          }, delay);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'persons');
        return;
      }
      
      const newPerson = { id: docRef.id, ...personData } as unknown as Person;

      const oppositeType = type === 'missing' ? 'found' : 'missing';
      const q = query(collection(db, 'persons'), where('type', '==', oppositeType), where('status', '==', 'active'));
      const snapshot = await getDocs(q);
      
      const potentialMatches = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Person));
      
      for (const candidate of potentialMatches) {
        const missingPerson = type === 'missing' ? newPerson : candidate;
        const foundPerson = type === 'found' ? newPerson : candidate;
        const comparison = await compareIndividuals(missingPerson, foundPerson);
        
        if (comparison.score > 0.85) { // Auto-resolution threshold
          try {
            await addDoc(collection(db, 'matches'), {
              missingPersonId: missingPerson.id,
              foundPersonId: foundPerson.id,
              confidenceScore: comparison.score,
              aiAnalysis: comparison.analysis,
              status: 'confirmed', // Auto-confirmed
              createdAt: serverTimestamp()
            });

            // Automatically resolve the case
            await updateDoc(doc(db, 'persons', missingPerson.id), {
              status: 'resolved',
              updatedAt: serverTimestamp()
            });
            
            await updateDoc(doc(db, 'persons', foundPerson.id), {
              status: 'resolved',
              updatedAt: serverTimestamp()
            });

          } catch (err) {
            console.error("Match/Resolution failed:", err);
          }
        } else if (comparison.score > 0.7) {
          try {
            await addDoc(collection(db, 'matches'), {
              missingPersonId: missingPerson.id,
              foundPersonId: foundPerson.id,
              confidenceScore: comparison.score,
              aiAnalysis: comparison.analysis,
              status: 'pending',
              createdAt: serverTimestamp()
            });
          } catch (err) {
            console.error("Match creation failed:", err);
          }
        }
      }

      setSuccess(true);
      setTimeout(() => {
        onSuccess();
      }, 2000);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'matches');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center space-y-8 glass-panel rounded-[3rem]">
        <motion.div 
          initial={{ scale: 0, rotate: -45 }}
          animate={{ scale: 1, rotate: 0 }}
          className="w-24 h-24 bg-emerald-500/20 text-emerald-400 rounded-2xl flex items-center justify-center border border-emerald-500/20 shadow-[0_0_30px_rgba(16,185,129,0.2)]"
        >
          <CheckCircle size={48} />
        </motion.div>
        <div className="space-y-2">
          <h2 className="text-3xl font-bold italic tracking-tight underline decoration-emerald-500/30 decoration-4 underline-offset-8">Report Filed</h2>
          <p className="text-slate-500 max-w-sm mx-auto text-sm">Neural network updated. AI Matching Engine is now scanning global databases for identity matches.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-12 text-center">
        <h2 className="text-3xl font-bold italic tracking-tight mb-2 uppercase">Community Support <span className="text-indigo-400">Report</span></h2>
        <p className="text-slate-500 text-sm">Synchronize field observation with the public safety network.</p>
        
        <div className="flex justify-center gap-3 mt-8">
          <button 
            type="button"
            onClick={() => setType('missing')}
            className={`px-8 py-2.5 rounded-xl text-xs font-black tracking-[0.2em] transition-all border-2 ${
              type === 'missing' ? 'bg-indigo-600 border-indigo-600 text-white shadow-xl shadow-indigo-900/40' : 'bg-slate-950/50 text-slate-500 border-slate-800 hover:border-slate-700'
            }`}
          >
            REPORT MISSING
          </button>
          <button 
            type="button"
            onClick={() => setType('found')}
            className={`px-8 py-2.5 rounded-xl text-xs font-black tracking-[0.2em] transition-all border-2 ${
              type === 'found' ? 'bg-amber-600 border-amber-600 text-white shadow-xl shadow-amber-900/40' : 'bg-slate-950/50 text-slate-500 border-slate-800 hover:border-slate-700'
            }`}
          >
            REPORT FOUND
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="glass-panel p-8 md:p-10 rounded-[2.5rem] shadow-2xl space-y-10">
        <div className="bg-slate-950/50 p-6 rounded-2xl border border-dashed border-slate-800">
          <label className="text-[10px] font-mono text-indigo-400 uppercase tracking-[0.3em] block mb-4">Neural Source Importer (Media/Social Link)</label>
          <div className="flex gap-3">
            <input 
              type="text" 
              placeholder="Paste news article or social media URL..."
              className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 text-sm outline-none focus:border-indigo-500/50 transition-all text-slate-300"
              value={urlToExtract}
              onChange={e => setUrlToExtract(e.target.value)}
            />
            <button 
              type="button"
              disabled={extracting}
              onClick={handleExtract}
              className="px-6 py-3 bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 rounded-xl text-xs font-bold hover:bg-indigo-600 hover:text-white transition-all disabled:opacity-50"
            >
              {extracting ? 'EXTRACTING...' : 'SYNC DATA'}
            </button>
          </div>
          <p className="mt-2 text-[9px] text-slate-600 italic">Automatically populates fields using AI-powered web traversal.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
          <div className="space-y-4">
            <label className="text-[10px] font-mono text-slate-500 uppercase tracking-[0.3em] block ml-1">Archive Photo Sync</label>
            <div className="flex gap-2">
              <div className="relative group flex-1">
                <Camera className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600 group-focus-within:text-indigo-400 transition-colors" size={18} />
                <input 
                  required
                  type="url" 
                  placeholder="Secure Image Link"
                  className="w-full pl-12 pr-4 py-3.5 bg-slate-950/50 border border-slate-800 rounded-xl outline-none focus:border-indigo-500/50 transition-all font-medium text-sm placeholder:text-slate-700"
                  value={formData.imageUrl}
                  onChange={e => setFormData({...formData, imageUrl: e.target.value})}
                />
              </div>
              <label className="flex items-center justify-center px-4 bg-slate-900 border border-slate-800 rounded-xl cursor-pointer hover:bg-slate-800 hover:border-indigo-500/50 transition-all text-slate-400">
                <Camera size={18} />
                <input 
                  type="file" 
                  accept="image/*" 
                  className="hidden" 
                  onChange={handleFileChange}
                />
              </label>
            </div>
            
            {formData.imageUrl && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="mt-4 aspect-4/3 rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 shadow-inner relative group"
              >
                <img src={formData.imageUrl} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" alt="Preview" />
                <div className="absolute inset-0 border-2 border-indigo-500/20 pointer-events-none" />
              </motion.div>
            )}
          </div>

          <div className="space-y-6">
            <div className="space-y-4">
              <label className="text-[10px] font-mono text-slate-500 uppercase tracking-[0.3em] block ml-1">Identity Tag ({type === 'found' ? 'Optional' : 'Required'})</label>
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600" size={18} />
                <input 
                  required={type === 'missing'}
                  type="text" 
                  placeholder="Full Legal Identity"
                  className="w-full pl-12 pr-4 py-3.5 bg-slate-950/50 border border-slate-800 rounded-xl outline-none focus:border-indigo-500/50 transition-all font-medium text-sm"
                  value={formData.name}
                  onChange={e => setFormData({...formData, name: e.target.value})}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-4">
                <label className="text-[10px] font-mono text-slate-500 uppercase tracking-[0.3em] block ml-1">Estimated Age</label>
                <input 
                  type="number" 
                  placeholder="Chronology"
                  className="w-full px-4 py-3.5 bg-slate-950/50 border border-slate-800 rounded-xl outline-none focus:border-indigo-500/50 transition-all font-medium text-sm"
                  value={formData.age}
                  onChange={e => setFormData({...formData, age: e.target.value})}
                />
              </div>
              <div className="space-y-4">
                <label className="text-[10px] font-mono text-slate-500 uppercase tracking-[0.3em] block ml-1">Gender Sync</label>
                <select 
                  className="w-full px-4 py-3.5 bg-slate-950/50 border border-slate-800 rounded-xl outline-none focus:border-indigo-500/50 transition-all font-medium text-sm appearance-none"
                  value={formData.gender}
                  onChange={e => setFormData({...formData, gender: e.target.value as any})}
                >
                  <option value="unknown" className="bg-slate-900">Selective</option>
                  <option value="male" className="bg-slate-900">Male Vector</option>
                  <option value="female" className="bg-slate-900">Female Vector</option>
                  <option value="other" className="bg-slate-900">Non-Binary</option>
                </select>
              </div>
            </div>

            <div className="space-y-4">
              <label className="text-[10px] font-mono text-slate-500 uppercase tracking-[0.3em] block ml-1">Terminal Location Code</label>
              <div className="relative">
                <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600" size={18} />
                <input 
                  required
                  type="text" 
                  placeholder="Zone, Sector, Landmark"
                  className="w-full pl-12 pr-4 py-3.5 bg-slate-950/50 border border-slate-800 rounded-xl outline-none focus:border-indigo-500/50 transition-all font-medium text-sm"
                  value={formData.lastSeenLocation}
                  onChange={e => setFormData({...formData, lastSeenLocation: e.target.value})}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
          <div className="space-y-4">
            <label className="text-[10px] font-mono text-slate-500 uppercase tracking-[0.3em] block ml-1">Geographic Selection</label>
            <div className="h-64 rounded-2xl overflow-hidden border border-slate-800">
              <MapContainer 
                center={[formData.latitude || 20.5937, formData.longitude || 78.9629]} 
                zoom={4} 
                style={{ height: '100%', width: '100%' }}
                scrollWheelZoom={false}
              >
                <TileLayer
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                />
                <LocationMarker 
                  onLocationSelect={handleLocationSelect} 
                  position={formData.latitude ? [formData.latitude, formData.longitude!] : null} 
                />
              </MapContainer>
            </div>
            <p className="text-[9px] text-slate-600 uppercase tracking-widest text-center">Click on map to pin precise coordinates</p>
          </div>

          <div className="space-y-4 flex flex-col h-full">
            <label className="text-[10px] font-mono text-slate-500 uppercase tracking-[0.3em] block ml-1">Qualitative Evidence & Metrics</label>
            <div className="relative flex-1">
              <Info className="absolute left-4 top-4 text-slate-700" size={18} />
              <textarea 
                required
                className="w-full h-full pl-12 pr-4 py-4 bg-slate-950/50 border border-slate-800 rounded-2xl outline-none focus:border-indigo-500/50 transition-all font-medium text-sm resize-none"
                placeholder="Unique identifiers, physical markers, and contextual timestamp data..."
                value={formData.description}
                onChange={e => setFormData({...formData, description: e.target.value})}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 p-4 bg-indigo-500/5 rounded-2xl border border-indigo-500/10">
          <AlertCircle className="text-indigo-400 shrink-0" size={18} />
          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest leading-relaxed">Community Notice: Accuracy is vital for successful coordination and field recovery efforts.</p>
        </div>

        <button 
          disabled={loading}
          className="w-full bg-indigo-600 text-white p-5 rounded-2xl font-black text-xs tracking-[0.3em] flex items-center justify-center gap-4 hover:bg-indigo-500 transition-all shadow-2xl shadow-indigo-900/40 disabled:opacity-50 disabled:cursor-not-allowed uppercase"
        >
          {loading ? (
            <>
              <Loader2 className="animate-spin" size={20} />
              Broadcasting Case to Network...
            </>
          ) : (
            <>
              Initialize Public Case Sync
              <div className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />
            </>
          )}
        </button>
      </form>
    </div>
  );
}

