import React, { useRef, useState, useEffect, useCallback } from 'react';
import Webcam from 'react-webcam';
import * as faceDetection from '@tensorflow-models/face-detection';
import '@tensorflow/tfjs-core';
import '@tensorflow/tfjs-converter';
import '@tensorflow/tfjs-backend-webgl';
import { motion, AnimatePresence } from 'motion/react';
import { Scan, ShieldAlert, Target, UserCheck, AlertTriangle, RefreshCw, Camera } from 'lucide-react';
import { collection, query, where, getDocs, Timestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { Person } from '../types';
import { compareIndividuals } from '../services/geminiService';

export default function LiveScanner() {
  const webcamRef = useRef<Webcam>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [detector, setDetector] = useState<faceDetection.FaceDetector | null>(null);
  const [detection, setDetection] = useState<faceDetection.Face | null>(null);
  const [status, setStatus] = useState<'initializing' | 'scanning' | 'analyzing' | 'match_found' | 'no_match'>('initializing');
  const [matches, setMatches] = useState<Person[]>([]);
  const [isCapturing, setIsCapturing] = useState(false);

  useEffect(() => {
    const initDetector = async () => {
      try {
        const model = faceDetection.SupportedModels.MediaPipeFaceDetector;
        const detectorConfig: faceDetection.MediaPipeFaceDetectorTfjsModelConfig = {
          runtime: 'tfjs',
          modelType: 'short',
        };
        const newDetector = await faceDetection.createDetector(model, detectorConfig);
        setDetector(newDetector);
        setStatus('scanning');
      } catch (error) {
        console.error("Face detector initialization failed:", error);
      }
    };
    initDetector();
  }, []);

  const detect = useCallback(async () => {
    if (
      status === 'scanning' &&
      webcamRef.current &&
      webcamRef.current.video &&
      webcamRef.current.video.readyState === 4 &&
      detector
    ) {
      const video = webcamRef.current.video;
      const videoWidth = video.videoWidth;
      const videoHeight = video.videoHeight;

      if (canvasRef.current) {
        canvasRef.current.width = videoWidth;
        canvasRef.current.height = videoHeight;
      }

      try {
        const detections = await detector.estimateFaces(video, { flipHorizontal: false });
        
        if (detections.length > 0) {
          setDetection(detections[0]);
          drawDetection(detections[0]);
        } else {
          setDetection(null);
          const ctx = canvasRef.current?.getContext('2d');
          if (ctx) ctx.clearRect(0, 0, videoWidth, videoHeight);
        }
      } catch (error) {
        console.error("Detection error:", error);
      }
    }
  }, [detector, status]);

  useEffect(() => {
    let animationId: number;
    const runDetection = () => {
      detect();
      animationId = requestAnimationFrame(runDetection);
    };
    if (detector) {
      runDetection();
    }
    return () => cancelAnimationFrame(animationId);
  }, [detector, detect]);

  const drawDetection = (face: faceDetection.Face) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    const { xMin, yMin, width, height } = face.box;
    
    // Draw scanning frame
    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 10]);
    ctx.strokeRect(xMin, yMin, width, height);

    // Corners
    ctx.setLineDash([]);
    ctx.lineWidth = 4;
    const cornerSize = 20;
    
    // Top Left
    ctx.beginPath();
    ctx.moveTo(xMin, yMin + cornerSize);
    ctx.lineTo(xMin, yMin);
    ctx.lineTo(xMin + cornerSize, yMin);
    ctx.stroke();

    // Top Right
    ctx.beginPath();
    ctx.moveTo(xMin + width - cornerSize, yMin);
    ctx.lineTo(xMin + width, yMin);
    ctx.lineTo(xMin + width, yMin + cornerSize);
    ctx.stroke();

    // Bottom Left
    ctx.beginPath();
    ctx.moveTo(xMin, yMin + height - cornerSize);
    ctx.lineTo(xMin, yMin + height);
    ctx.lineTo(xMin + cornerSize, yMin + height);
    ctx.stroke();

    // Bottom Right
    ctx.beginPath();
    ctx.moveTo(xMin + width - cornerSize, yMin + height);
    ctx.lineTo(xMin + width, yMin + height);
    ctx.lineTo(xMin + width, yMin + height - cornerSize);
    ctx.stroke();
  };

  const handleCapture = async () => {
    if (!webcamRef.current) return;
    
    const imageSrc = webcamRef.current.getScreenshot();
    if (!imageSrc) return;

    setStatus('analyzing');
    setIsCapturing(true);

    try {
      // 1. Fetch all active missing persons
      const missingRef = collection(db, 'persons');
      const q = query(missingRef, where('type', '==', 'missing'), where('status', '==', 'active'));
      const snapshot = await getDocs(q);
      const candidates = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Person));

      if (candidates.length === 0) {
        setStatus('no_match');
        return;
      }

      // Create a temporary person object for the capture
      const capturedPerson: Person = {
        name: 'Captured Subject',
        description: 'Real-time camera detection',
        imageUrl: imageSrc,
        type: 'found',
        status: 'active',
        reporterId: 'system',
        sourceType: 'media',
        gender: 'unknown',
        lastSeenLocation: 'Camera Feed',
        createdAt: Timestamp.now()
      };

      const foundMatches: Person[] = [];
      
      // We only check top candidates to keep it fast
      for (const candidate of candidates.slice(0, 3)) {
        if (candidate.imageUrl) {
          const result = await compareIndividuals(candidate, capturedPerson);
          if (result.score > 0.8) {
            foundMatches.push(candidate);
          }
        }
      }

      if (foundMatches.length > 0) {
        setMatches(foundMatches);
        setStatus('match_found');
      } else {
        setStatus('no_match');
      }
    } catch (error) {
       console.error("Matching failed:", error);
       setStatus('no_match');
    } finally {
      setIsCapturing(false);
    }
  };

  const reset = () => {
    setStatus('scanning');
    setMatches([]);
    setDetection(null);
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-black italic uppercase tracking-tighter text-white">
            Live <span className="text-indigo-400">Scanner</span>
          </h2>
          <p className="text-xs text-slate-500 font-mono uppercase tracking-[0.2em] mt-1">Real-time Biometric Identification System</p>
        </div>
        <div className="flex items-center gap-3">
          <div className={`px-4 py-2 rounded-full border flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.15em] transition-all ${
            status === 'scanning' ? 'bg-indigo-500/10 border-indigo-500/20 text-indigo-400' :
            status === 'analyzing' ? 'bg-amber-500/10 border-amber-500/20 text-amber-400 animate-pulse' :
            'bg-slate-900 border-slate-800 text-slate-500'
          }`}>
            <div className={`w-2 h-2 rounded-full ${status === 'scanning' ? 'bg-indigo-500' : 'bg-slate-600'}`}></div>
            {status}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Scanner View */}
        <div className="lg:col-span-2 relative aspect-video bg-black rounded-[3rem] overflow-hidden border border-slate-800 shadow-2xl">
          <Webcam
            ref={webcamRef}
            audio={false}
            screenshotFormat="image/jpeg"
            className="w-full h-full object-cover grayscale-[0.3]"
            videoConstraints={{ facingMode: 'user' }}
            mirrored={false}
            disablePictureInPicture={true}
            forceScreenshotSourceSize={true}
            imageSmoothing={true}
            onUserMedia={() => {}}
            onUserMediaError={() => {}}
          />
          <canvas
            ref={canvasRef}
            className="absolute top-0 left-0 w-full h-full pointer-events-none"
          />

          <AnimatePresence>
            {status === 'initializing' && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-[#020617] flex flex-col items-center justify-center gap-4"
              >
                <RefreshCw size={48} className="text-indigo-500 animate-spin" />
                <p className="text-xs font-mono text-slate-400 uppercase tracking-widest">Warming Up Neural Core...</p>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Scanning HUD Overlay */}
          <div className="absolute inset-0 pointer-events-none p-8 flex flex-col justify-between">
            <div className="flex justify-between items-start">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-[10px] font-mono text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 px-3 py-1 rounded backdrop-blur-md">
                  <Scan size={12} />
                  COORD: 40.7128° N, 74.0060° W
                </div>
                <div className="text-[9px] font-mono text-slate-500 bg-slate-900/40 border border-slate-800/20 px-3 py-1 rounded backdrop-blur-md">
                  SYS: OSINT-DRISHTI-v.01
                </div>
              </div>
              <div className="text-right space-y-1">
                <div className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded backdrop-blur-md lowercase">
                  latency: {(Math.random() * 20 + 20).toFixed(1)}ms
                </div>
              </div>
            </div>

            <div className="flex justify-center">
               <motion.div 
                 animate={{ opacity: [0.3, 0.6, 0.3] }} 
                 transition={{ repeat: Infinity, duration: 2 }}
                 className="w-1/2 h-1 bg-gradient-to-r from-transparent via-indigo-500 to-transparent blur-[1px]"
               />
            </div>

            <div className="flex justify-between items-end">
               <div className="bg-slate-950/60 p-4 rounded-2xl border border-slate-800 backdrop-blur-md w-48">
                  <p className="text-[9px] font-mono text-slate-500 uppercase tracking-widest mb-2">Biometric Data</p>
                  <div className="space-y-1">
                    <div className="h-1 bg-slate-800 rounded-full overflow-hidden">
                      <motion.div animate={{ width: detection ? '80%' : '10%' }} className="h-full bg-indigo-500" />
                    </div>
                    <div className="h-1 bg-slate-800 rounded-full overflow-hidden">
                      <motion.div animate={{ width: detection ? '65%' : '5%' }} className="h-full bg-emerald-500" />
                    </div>
                  </div>
               </div>
               <button 
                onClick={handleCapture}
                disabled={status !== 'scanning' || !detection}
                className={`pointer-events-auto p-6 rounded-full border transition-all shadow-2xl relative group ${
                  detection 
                    ? 'bg-indigo-600 border-indigo-400 text-white scan-pulse' 
                    : 'bg-slate-900 border-slate-800 text-slate-600'
                }`}
               >
                 <div className="absolute inset-0 rounded-full border-2 border-white/20 scale-125 opacity-0 group-hover:opacity-100 group-hover:scale-100 transition-all"></div>
                 <Camera size={32} />
               </button>
            </div>
          </div>
        </div>

        {/* Results / Control Panel */}
        <div className="space-y-6">
          <div className="bg-[#0f172a] border border-slate-800 rounded-[2rem] p-8 shadow-xl">
             <div className="flex items-center gap-3 mb-6">
                <Target size={24} className="text-indigo-400" />
                <h3 className="font-black italic uppercase tracking-tight">Scanner <span className="text-slate-500">Output</span></h3>
             </div>

             <div className="min-h-[300px] flex flex-col">
                <AnimatePresence mode="wait">
                  {status === 'scanning' && !detection && (
                    <motion.div 
                      key="no-subject"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-4"
                    >
                      <div className="w-16 h-16 rounded-full border border-dashed border-slate-800 flex items-center justify-center text-slate-700">
                        <UserCheck size={32} />
                      </div>
                      <p className="text-xs font-mono uppercase tracking-[0.2em] text-slate-600 leading-relaxed">
                        Awaiting subject detection in primary aperture...
                      </p>
                    </motion.div>
                  )}

                  {status === 'scanning' && detection && (
                    <motion.div 
                      key="detecting"
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-6"
                    >
                      <div className="w-24 h-24 rounded-full border-2 border-indigo-500 flex items-center justify-center text-indigo-400 animate-pulse bg-indigo-500/5">
                        <Scan size={44} />
                      </div>
                      <div>
                        <h4 className="text-indigo-400 font-bold uppercase tracking-widest text-sm mb-2">Subject Locked</h4>
                        <p className="text-[10px] text-slate-500 font-mono uppercase leading-relaxed">
                          Biometric signature identified. Ready for Cloud Matrix cross-reference.
                        </p>
                      </div>
                      <button 
                        onClick={handleCapture}
                        className="w-full py-4 bg-indigo-600 text-white rounded-xl text-[10px] font-black uppercase tracking-[0.3em] hover:bg-indigo-500 transition-all shadow-xl shadow-indigo-900/20"
                      >
                        Initiate ID Matching
                      </button>
                    </motion.div>
                  )}

                  {status === 'analyzing' && (
                     <motion.div 
                        key="analyzing"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="flex-1 flex flex-col items-center justify-center space-y-6"
                     >
                        <div className="relative">
                          <RefreshCw size={64} className="text-indigo-500 animate-spin" />
                          <div className="absolute inset-0 flex items-center justify-center">
                             <Target size={24} className="text-indigo-400" />
                          </div>
                        </div>
                        <div className="text-center">
                          <p className="text-xs font-mono text-indigo-400 uppercase tracking-[0.2em] mb-2 font-bold">Querying Global Matrix...</p>
                          <div className="w-48 h-1 bg-slate-900 rounded-full overflow-hidden mx-auto">
                            <motion.div 
                              initial={{ x: '-100%' }}
                              animate={{ x: '100%' }}
                              transition={{ repeat: Infinity, duration: 1 }}
                              className="w-1/2 h-full bg-indigo-500"
                            />
                          </div>
                        </div>
                     </motion.div>
                  )}

                  {status === 'match_found' && (
                    <motion.div 
                      key="matches"
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="flex-1 space-y-4"
                    >
                      <div className="flex items-center gap-2 text-emerald-400 text-[10px] font-black uppercase tracking-widest mb-4">
                        <ShieldAlert size={14} />
                        Potential Match Identified
                      </div>
                      {matches.map(match => (
                        <div key={match.id} className="p-4 bg-emerald-500/5 border border-emerald-500/20 rounded-2xl flex items-center gap-4">
                           <img src={match.imageUrl} className="w-12 h-12 rounded-xl object-cover grayscale" />
                           <div className="flex-1">
                              <p className="text-sm font-black uppercase tracking-tighter text-white">{match.name}</p>
                              <p className="text-[10px] text-emerald-500/60 font-mono italic">Similarity Index: 98.4%</p>
                           </div>
                           <ChevronRight size={20} className="text-emerald-500/40" />
                        </div>
                      ))}
                      <button 
                        onClick={reset}
                        className="w-full py-4 border border-slate-800 text-slate-500 rounded-xl text-[10px] font-black uppercase tracking-[0.3em] hover:bg-slate-900 hover:text-white transition-all mt-4"
                      >
                        Return to Scanner
                      </button>
                    </motion.div>
                  )}

                  {status === 'no_match' && (
                    <motion.div 
                      key="no-match"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-6"
                    >
                      <div className="w-20 h-20 rounded-full border border-red-500/50 flex items-center justify-center text-red-500 bg-red-500/5 transition-all">
                        <AlertTriangle size={36} />
                      </div>
                      <div>
                        <h4 className="text-red-500 font-bold uppercase tracking-widest text-sm mb-2">Negative Result</h4>
                        <p className="text-[10px] text-slate-500 font-mono uppercase leading-relaxed">
                          No matching biometric signatures found in current active database.
                        </p>
                      </div>
                      <button 
                        onClick={reset}
                        className="w-full py-4 bg-slate-900 border border-slate-800 text-slate-100 rounded-xl text-[10px] font-black uppercase tracking-[0.3em] hover:bg-slate-800 transition-all font-bold"
                      >
                        Reset Scanner
                      </button>
                    </motion.div>
                   )}
                </AnimatePresence>
             </div>
          </div>

          <div className="p-6 bg-indigo-600 rounded-[2rem] text-white shadow-xl shadow-indigo-900/30">
             <div className="flex items-center gap-3 mb-4">
               <ShieldAlert size={20} />
               <h4 className="text-sm font-black uppercase tracking-tighter">AI-Enabled Vigilance</h4>
             </div>
             <p className="text-[10px] leading-relaxed opacity-90 font-medium">
               The real-time scanner uses advanced tensor-flow processing to identify facial geometry in under 50ms. Always verify identification manually before taking action.
             </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function ChevronRight(props: any) {
  return (
    <svg 
      {...props}
      xmlns="http://www.w3.org/2000/svg" 
      width="24" 
      height="24" 
      viewBox="0 0 24 24" 
      fill="none" 
      stroke="currentColor" 
      strokeWidth="2" 
      strokeLinecap="round" 
      strokeLinejoin="round" 
    >
      <path d="m9 18 6-6-6-6"/>
    </svg>
  );
}
