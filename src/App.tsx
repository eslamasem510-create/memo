/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI } from "@google/genai";
import { 
  Upload, 
  Languages, 
  FileVideo, 
  Play, 
  Pause, 
  RotateCcw, 
  CheckCircle2, 
  AlertCircle,
  Loader2,
  Download,
  Type,
  Settings,
  Monitor,
  Activity,
  Layers,
  Clock,
  Maximize2,
  Volume2,
  Sparkles,
  Globe,
  ChevronDown,
  FileText,
  Layout
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// Types
interface TranscriptionSegment {
  start: string;
  end: string;
  original: string;
  translated: string;
}

const TARGET_LANGUAGES = [
  { code: 'ar', name: 'Arabic', flag: '🇸🇦' },
  { code: 'en', name: 'English', flag: '🇺🇸' },
  { code: 'es', name: 'Spanish', flag: '🇪🇸' },
  { code: 'fr', name: 'French', flag: '🇫🇷' },
  { code: 'de', name: 'German', flag: '🇩🇪' },
  { code: 'zh', name: 'Chinese', flag: '🇨🇳' },
  { code: 'ja', name: 'Japanese', flag: '🇯🇵' },
];

export default function App() {
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [targetLang, setTargetLang] = useState('ar');
  const [isProcessing, setIsProcessing] = useState(false);
  const [result, setResult] = useState<TranscriptionSegment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [activeSegmentIndex, setActiveSegmentIndex] = useState<number | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  
  // Advanced Options
  const [translationType, setTranslationType] = useState<'burn-in' | 'srt'>('burn-in');
  const [subtitlePosition, setSubtitlePosition] = useState<'bottom' | 'top'>('bottom');
  const [fontSize, setFontSize] = useState<'small' | 'medium' | 'large'>('medium');
  const [fontFamily, setFontFamily] = useState('Sans');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const segmentRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Helper to convert "MM:SS" or "HH:MM:SS" to seconds
  const timeToSeconds = (timeStr: string): number => {
    const parts = timeStr.split(':').map(Number);
    if (parts.length === 2) {
      return parts[0] * 60 + parts[1];
    } else if (parts.length === 3) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    return 0;
  };

  // Update active segment based on video time
  const handleTimeUpdate = () => {
    if (!videoRef.current || !result) return;
    const time = videoRef.current.currentTime;
    setCurrentTime(time);

    const index = result.findIndex(segment => {
      const start = timeToSeconds(segment.start);
      const end = timeToSeconds(segment.end);
      return time >= start && time <= end;
    });

    if (index !== -1 && index !== activeSegmentIndex) {
      setActiveSegmentIndex(index);
    }
  };

  // Auto-scroll to active segment
  useEffect(() => {
    if (activeSegmentIndex !== null && segmentRefs.current[activeSegmentIndex]) {
      segmentRefs.current[activeSegmentIndex]?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeSegmentIndex]);

  const handleSegmentClick = (startTime: string) => {
    if (videoRef.current) {
      videoRef.current.currentTime = timeToSeconds(startTime);
      videoRef.current.play();
    }
  };

  const handleDownload = async () => {
    if (!videoFile || !result) return;
    setIsDownloading(true);
    setError(null);
    
    try {
      // Create a FormData object to send the video and subtitles
      const formData = new FormData();
      formData.append("video", videoFile);
      formData.append("subtitles", JSON.stringify(result));
      formData.append("translationType", translationType);
      formData.append("subtitlePosition", subtitlePosition);
      formData.append("fontSize", fontSize);
      formData.append("fontFamily", fontFamily);

      const response = await fetch("/api/merge", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error("Server error during merge:", errorData);
        throw new Error(errorData.error || `فشل في معالجة التحميل (${response.status})`);
      }

      // Get the merged video or ASS as a blob
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      
      const link = document.createElement("a");
      link.href = url;
      
      const extension = translationType === 'srt' ? 'ass' : (videoFile.name.split('.').pop() || 'mp4');
      link.download = `translated_${videoFile.name.split('.')[0]}.${extension}`;
      
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      
    } catch (err: any) {
      console.error("Export failed:", err);
      setError(err.message || "حدث خطأ أثناء التحميل. يرجى المحاولة مرة أخرى.");
    } finally {
      setIsDownloading(false);
      setProgress(0);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFile(file);
    }
  };

  const handleFile = (file: File) => {
    if (file.type.startsWith('video/')) {
      setVideoFile(file);
      setVideoUrl(URL.createObjectURL(file));
      setResult(null);
      setError(null);
    } else {
      setError("Please upload a valid video file.");
    }
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = () => {
    setIsDragging(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFile(file);
    }
  };

  const processVideo = async () => {
    if (!videoFile) return;

    setIsProcessing(true);
    setError(null);
    setProgress(10);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
      const model = ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [
          {
            inlineData: {
              mimeType: videoFile.type,
              data: await fileToBase64(videoFile)
            }
          },
          {
            text: `Transcribe this video and translate it into ${targetLang}. 
            Return the result as a JSON array of objects with the following structure:
            { "start": "00:00", "end": "00:05", "original": "text in original language", "translated": "text in ${targetLang}" }
            
            Professional Subtitle Rules:
            1. Each segment must contain both the original text and the translated text.
            2. Maximum 2 lines per segment (one for original, one for translated).
            3. Maximum 8 words per line for readability.
            4. Ensure timestamps are extremely accurate to the speech.
            5. If the speaker pauses, break into a new segment.`
          }
        ],
        config: {
          responseMimeType: "application/json"
        }
      });

      setProgress(50);
      const response = await model;
      const text = response.text;
      
      if (text) {
        const parsed = JSON.parse(text);
        setResult(parsed);
        setProgress(100);
      } else {
        throw new Error("No transcription generated.");
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || "An error occurred during processing.");
    } finally {
      setIsProcessing(false);
    }
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const base64String = (reader.result as string).split(',')[1];
        resolve(base64String);
      };
      reader.onerror = error => reject(error);
    });
  };

  const reset = () => {
    setVideoFile(null);
    setVideoUrl(null);
    setResult(null);
    setError(null);
    setProgress(0);
  };

  return (
    <div className="min-h-screen bg-[#09090B] text-[#FAFAFA] font-sans selection:bg-emerald-500/30 flex flex-col">
      {/* Top Navigation / Toolbar */}
      <header className="h-16 border-b border-white/5 bg-[#121214]/90 backdrop-blur-xl sticky top-0 z-50 px-6 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-8">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-emerald-500 rounded-xl flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <Monitor className="text-black w-5 h-5" />
            </div>
            <div className="flex flex-col">
              <span className="font-display font-black text-sm tracking-widest uppercase text-white">AI VIDEO TRANSLATOR</span>
              <span className="text-[9px] text-emerald-500/60 font-mono tracking-widest uppercase">Professional Render Engine</span>
            </div>
          </div>
          <div className="h-6 w-[1px] bg-white/10 hidden md:block" />
          <div className="hidden md:flex items-center gap-6 text-[10px] font-mono text-white/40 uppercase tracking-widest">
            <span className="flex items-center gap-2">
              <div className={`w-1.5 h-1.5 rounded-full ${isProcessing ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}`} />
              Status: {isProcessing ? 'Processing' : 'Ready'}
            </span>
            <span className="flex items-center gap-2">
              <Layers className="w-3.5 h-3.5" /> 
              Project: <span className="text-white/60">{videoFile ? videoFile.name : 'Untitled Project'}</span>
            </span>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          {result && (
            <button 
              onClick={handleDownload}
              disabled={isDownloading}
              className="flex items-center gap-2 px-5 py-2 bg-emerald-500 text-black rounded-xl text-[11px] font-black uppercase tracking-widest transition-all hover:bg-emerald-400 hover:scale-105 active:scale-95 disabled:opacity-50 shadow-lg shadow-emerald-500/20"
            >
              {isDownloading ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> جاري التحميل...</>
              ) : (
                <><Download className="w-4 h-4" /> تحميل الفيديو</>
              )}
            </button>
          )}
          <button className="p-2.5 hover:bg-white/5 rounded-xl transition-all text-white/40 hover:text-white hover:scale-110">
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-hidden flex flex-col lg:flex-row p-4 gap-4">
        {/* Left Sidebar: Settings & Assets */}
        <aside className="w-full lg:w-[380px] flex flex-col gap-4 shrink-0 overflow-y-auto custom-scrollbar pr-1">
          {/* Import Source */}
          <section className="bg-[#18181B] border border-white/5 rounded-2xl p-6 space-y-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-white/40 flex items-center gap-2">
                <FileVideo className="w-4 h-4 text-emerald-500" /> Import Source
              </h3>
              {videoFile && (
                <button onClick={reset} className="text-[10px] font-bold text-red-500/60 hover:text-red-500 uppercase tracking-widest transition-colors">
                  Remove
                </button>
              )}
            </div>
            
            {!videoFile ? (
              <div 
                onDragOver={onDragOver}
                onDragLeave={onDragLeave}
                onDrop={onDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`group border-2 border-dashed rounded-2xl p-10 flex flex-col items-center justify-center gap-5 transition-all cursor-pointer ${
                  isDragging 
                    ? 'border-emerald-500 bg-emerald-500/10 scale-[0.98]' 
                    : 'border-white/10 hover:border-emerald-500/40 hover:bg-white/[0.02]'
                }`}
              >
                <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Upload className={`w-8 h-8 ${isDragging ? 'text-emerald-500' : 'text-white/20'} group-hover:text-emerald-500 transition-colors`} />
                </div>
                <div className="text-center space-y-2">
                  <p className="text-xs font-bold text-white/80 uppercase tracking-widest">Drag & Drop Video</p>
                  <p className="text-[10px] text-white/30 uppercase tracking-[0.2em]">Or click to browse files</p>
                </div>
                <button className="px-6 py-2.5 bg-white/5 hover:bg-white/10 text-white rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all border border-white/10">
                  Select File
                </button>
                <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="video/*" className="hidden" />
              </div>
            ) : (
              <div className="bg-black/40 rounded-2xl p-4 border border-white/5 space-y-4">
                <div className="aspect-video bg-black rounded-xl overflow-hidden relative group">
                  <video src={videoUrl!} className="w-full h-full object-cover opacity-50 group-hover:opacity-70 transition-opacity" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-12 h-12 bg-emerald-500 rounded-full flex items-center justify-center shadow-xl shadow-emerald-500/20 group-hover:scale-110 transition-transform">
                      <Play className="w-6 h-6 text-black ml-1" />
                    </div>
                  </div>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate text-white/90">{videoFile.name}</p>
                    <p className="text-[9px] font-mono text-white/20 uppercase tracking-widest mt-1">
                      {(videoFile.size / (1024 * 1024)).toFixed(2)} MB • MP4
                    </p>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                </div>
              </div>
            )}
          </section>

          {/* Render Settings */}
          <section className="bg-[#18181B] border border-white/5 rounded-2xl p-6 space-y-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-white/40 flex items-center gap-2">
                <Settings className="w-4 h-4 text-emerald-500" /> Render Settings
              </h3>
            </div>
            
            <div className="space-y-5">
              <div className="space-y-3">
                <label className="text-[10px] font-black uppercase tracking-widest text-white/30 flex items-center gap-2">
                  <Globe className="w-3.5 h-3.5" /> Target Language
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {TARGET_LANGUAGES.map(lang => (
                    <button
                      key={lang.code}
                      onClick={() => setTargetLang(lang.code)}
                      className={`flex items-center justify-between px-4 py-3 rounded-xl border transition-all ${
                        targetLang === lang.code 
                          ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-500' 
                          : 'bg-black/20 border-white/5 text-white/50 hover:border-white/10 hover:bg-black/40'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-lg">{lang.flag}</span>
                        <span className="text-xs font-bold uppercase tracking-widest">{lang.name}</span>
                      </div>
                      {targetLang === lang.code && <CheckCircle2 className="w-4 h-4" />}
                    </button>
                  ))}
                </div>
              </div>

              {/* Advanced Options Toggle */}
              <div className="pt-2">
                <button 
                  onClick={() => setShowAdvanced(!showAdvanced)}
                  className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-white/30 hover:text-white/60 transition-colors"
                >
                  <Settings className={`w-3.5 h-3.5 transition-transform ${showAdvanced ? 'rotate-90' : ''}`} />
                  Advanced Options
                </button>
                
                <AnimatePresence>
                  {showAdvanced && (
                    <motion.div 
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden space-y-4 pt-4"
                    >
                      <div className="space-y-2">
                        <label className="text-[9px] font-bold uppercase tracking-widest text-white/20">Translation Type</label>
                        <div className="grid grid-cols-2 gap-2">
                          <button 
                            onClick={() => setTranslationType('burn-in')}
                            className={`py-2 rounded-lg text-[9px] font-bold uppercase tracking-widest border transition-all ${translationType === 'burn-in' ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-500' : 'bg-black/20 border-white/5 text-white/40'}`}
                          >
                            Burn-in
                          </button>
                          <button 
                            onClick={() => setTranslationType('srt')}
                            className={`py-2 rounded-lg text-[9px] font-bold uppercase tracking-widest border transition-all ${translationType === 'srt' ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-500' : 'bg-black/20 border-white/5 text-white/40'}`}
                          >
                            Separate ASS
                          </button>
                        </div>
                      </div>
                      
                      <div className="space-y-2">
                        <label className="text-[9px] font-bold uppercase tracking-widest text-white/20">Position</label>
                        <div className="grid grid-cols-2 gap-2">
                          <button 
                            onClick={() => setSubtitlePosition('bottom')}
                            className={`py-2 rounded-lg text-[9px] font-bold uppercase tracking-widest border transition-all ${subtitlePosition === 'bottom' ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-500' : 'bg-black/20 border-white/5 text-white/40'}`}
                          >
                            Bottom
                          </button>
                          <button 
                            onClick={() => setSubtitlePosition('top')}
                            className={`py-2 rounded-lg text-[9px] font-bold uppercase tracking-widest border transition-all ${subtitlePosition === 'top' ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-500' : 'bg-black/20 border-white/5 text-white/40'}`}
                          >
                            Top
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="text-[9px] font-bold uppercase tracking-widest text-white/20">Font Family</label>
                        <div className="grid grid-cols-2 gap-2">
                          {['Sans', 'Serif', 'Monospace', 'Arial'].map(font => (
                            <button 
                              key={font}
                              onClick={() => setFontFamily(font)}
                              className={`py-2 rounded-lg text-[9px] font-bold uppercase tracking-widest border transition-all ${fontFamily === font ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-500' : 'bg-black/20 border-white/5 text-white/40'}`}
                            >
                              {font}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="text-[9px] font-bold uppercase tracking-widest text-white/20">Font Size</label>
                        <div className="grid grid-cols-3 gap-2">
                          {(['small', 'medium', 'large'] as const).map(size => (
                            <button 
                              key={size}
                              onClick={() => setFontSize(size)}
                              className={`py-2 rounded-lg text-[9px] font-bold uppercase tracking-widest border transition-all ${fontSize === size ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-500' : 'bg-black/20 border-white/5 text-white/40'}`}
                            >
                              {size}
                            </button>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <button
                onClick={processVideo}
                disabled={isProcessing || !videoFile}
                className="w-full py-4 bg-emerald-500 text-black rounded-2xl font-black text-xs uppercase tracking-[0.2em] flex items-center justify-center gap-3 hover:bg-emerald-400 hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-30 disabled:hover:scale-100 shadow-xl shadow-emerald-500/20 group"
              >
                {isProcessing ? (
                  <><Loader2 className="w-5 h-5 animate-spin" /> جاري المعالجة...</>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5 group-hover:animate-pulse" /> 
                    ترجمة الفيديو
                  </>
                )}
              </button>

              {result && !isProcessing && (
                <button
                  onClick={handleDownload}
                  disabled={isDownloading}
                  className="w-full py-4 bg-white/5 text-white border border-white/10 rounded-2xl font-black text-xs uppercase tracking-[0.2em] flex items-center justify-center gap-3 hover:bg-white/10 hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-30 shadow-xl group"
                >
                  {isDownloading ? (
                    <><Loader2 className="w-5 h-5 animate-spin" /> جاري التحميل...</>
                  ) : (
                    <>
                      <Download className="w-5 h-5 group-hover:bounce" /> 
                      تحميل الفيديو المترجم
                    </>
                  )}
                </button>
              )}

              {isProcessing && (
                <div className="space-y-3">
                  <div className="h-2 w-full bg-white/5 rounded-full overflow-hidden p-[2px]">
                    <motion.div 
                      className="h-full bg-emerald-500 rounded-full shadow-[0_0_10px_rgba(16,185,129,0.5)]" 
                      initial={{ width: 0 }} 
                      animate={{ width: `${progress}%` }} 
                    />
                  </div>
                  <div className="flex justify-between text-[10px] font-mono text-white/30 uppercase tracking-widest">
                    <span className="flex items-center gap-2"><Loader2 className="w-3 h-3 animate-spin" /> AI Engine Active</span>
                    <span className="text-emerald-500 font-bold">{progress}%</span>
                  </div>
                </div>
              )}
            </div>
          </section>
        </aside>

        {/* Right Area: Preview & Timeline */}
        <div className="flex-1 flex flex-col gap-4 min-w-0">
          {/* Program Monitor */}
          <section className="flex-[3] bg-[#18181B] border border-white/5 rounded-3xl flex flex-col relative overflow-hidden shadow-2xl">
            <div className="h-12 border-b border-white/5 bg-black/20 flex items-center justify-between px-6 shrink-0">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                  <span className="text-[10px] font-black uppercase tracking-widest text-white/60">Program Monitor</span>
                </div>
                <div className="h-4 w-[1px] bg-white/10" />
                <span className="text-[10px] font-mono text-emerald-500 font-bold tracking-widest">
                  {Math.floor(currentTime / 60).toString().padStart(2, '0')}:
                  {(currentTime % 60).toFixed(2).padStart(5, '0')}
                </span>
              </div>
              <div className="flex items-center gap-4">
                <button className="text-white/40 hover:text-white transition-all hover:scale-110"><Volume2 className="w-4 h-4" /></button>
                <button className="text-white/40 hover:text-white transition-all hover:scale-110"><Maximize2 className="w-4 h-4" /></button>
              </div>
            </div>

            <div className="flex-1 relative flex items-center justify-center bg-black/40 p-4">
              {videoUrl ? (
                <div className="relative max-w-full max-h-full group">
                  <video 
                    ref={videoRef}
                    src={videoUrl} 
                    className="max-w-full max-h-full rounded-xl shadow-2xl shadow-black/50"
                    onTimeUpdate={handleTimeUpdate}
                    controls
                  />
                  
                  {/* On-Video Subtitle Overlay */}
                  <AnimatePresence>
                    {activeSegmentIndex !== null && result && (
                      <motion.div 
                        initial={{ opacity: 0, y: 20, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        className={`absolute ${subtitlePosition === 'bottom' ? 'bottom-16' : 'top-16'} left-0 right-0 flex justify-center px-12 pointer-events-none z-10`}
                      >
                        <div className="bg-black/80 backdrop-blur-xl px-8 py-4 rounded-2xl border border-white/10 text-center max-w-3xl shadow-2xl">
                          <p className={`font-bold text-white/40 mb-1 leading-tight ${
                            fontSize === 'small' ? 'text-sm' : fontSize === 'medium' ? 'text-base' : 'text-xl'
                          }`}>
                            {result[activeSegmentIndex].original}
                          </p>
                          <p className={`font-bold text-white leading-tight drop-shadow-lg ${
                            fontSize === 'small' ? 'text-lg' : fontSize === 'medium' ? 'text-2xl md:text-3xl' : 'text-4xl md:text-5xl'
                          } ${targetLang === 'ar' ? 'font-serif' : 'font-display tracking-tight'}`}>
                            {result[activeSegmentIndex].translated}
                          </p>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-6 text-white/5">
                  <div className="w-24 h-24 border-2 border-dashed border-white/5 rounded-full flex items-center justify-center">
                    <Monitor className="w-10 h-10" />
                  </div>
                  <p className="text-[11px] font-black uppercase tracking-[0.5em]">No Signal Input</p>
                </div>
              )}
            </div>
          </section>

          {/* Subtitle Feed & Timeline */}
          <section className="flex-[2] flex flex-col lg:flex-row gap-4 min-h-0">
            {/* Translation Feed */}
            <div className="flex-1 bg-[#18181B] border border-white/5 rounded-3xl flex flex-col overflow-hidden shadow-xl">
              <div className="h-10 border-b border-white/5 flex items-center px-5 shrink-0 bg-black/20">
                <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40 flex items-center gap-2">
                  <Type className="w-3.5 h-3.5 text-emerald-500" /> Translation Feed
                </h3>
              </div>
              <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-4" ref={scrollContainerRef}>
                {!result ? (
                  <div className="h-full flex flex-col items-center justify-center text-white/5 gap-4">
                    <Activity className="w-10 h-10" />
                    <p className="text-[10px] font-black uppercase tracking-widest text-center">Waiting for<br/>AI Analysis</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {result.map((segment, idx) => (
                      <motion.div
                        key={idx}
                        ref={el => segmentRefs.current[idx] = el}
                        onClick={() => handleSegmentClick(segment.start)}
                        initial={{ opacity: 0.3 }}
                        animate={{ 
                          opacity: activeSegmentIndex === idx ? 1 : 0.3,
                          x: activeSegmentIndex === idx ? 10 : 0,
                          backgroundColor: activeSegmentIndex === idx ? 'rgba(16, 185, 129, 0.1)' : 'transparent'
                        }}
                        className={`p-4 rounded-2xl cursor-pointer transition-all border ${
                          activeSegmentIndex === idx ? 'border-emerald-500/30' : 'border-transparent hover:bg-white/5'
                        }`}
                      >
                        <div className="flex items-center gap-3 mb-2">
                          <span className="text-[9px] font-mono font-bold text-emerald-500/60">{segment.start}</span>
                          <div className="h-[1px] flex-1 bg-white/5" />
                          <span className="text-[9px] font-mono font-bold text-white/20">{segment.end}</span>
                        </div>
                        <p className={`text-lg font-bold leading-tight ${targetLang === 'ar' ? 'font-serif' : 'font-display tracking-tight'} ${activeSegmentIndex === idx ? 'text-white' : 'text-white/60'}`}>
                          {segment.translated}
                        </p>
                        <p className="text-[10px] mt-2 text-white/20 italic font-mono truncate">
                          {segment.original}
                        </p>
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Timeline View */}
            <div className="flex-1 bg-[#18181B] border border-white/5 rounded-3xl flex flex-col overflow-hidden shadow-xl">
              <div className="h-10 border-b border-white/5 flex items-center px-5 shrink-0 bg-black/20">
                <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40 flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-emerald-500" /> Timeline Tracks
                </h3>
              </div>
              <div className="flex-1 overflow-x-auto custom-scrollbar p-6 flex items-center bg-black/40 relative">
                {!result ? (
                  <div className="w-full h-full flex flex-col items-center justify-center text-white/5 gap-3">
                    <Layers className="w-8 h-8" />
                    <p className="text-[9px] font-black uppercase tracking-[0.5em]">Empty Timeline</p>
                  </div>
                ) : (
                  <div className="flex gap-1 min-w-full h-24 items-center relative">
                    {/* Playhead */}
                    {videoRef.current && (
                      <div 
                        className="absolute top-0 bottom-0 w-[2px] bg-emerald-500 z-20 shadow-[0_0_15px_rgba(16,185,129,0.8)]"
                        style={{ 
                          left: `${(currentTime / (videoRef.current.duration || 1)) * 100}%`,
                          transition: 'left 0.1s linear'
                        }}
                      >
                        <div className="absolute -top-1 -left-1 w-2.5 h-2.5 bg-emerald-500 rotate-45" />
                      </div>
                    )}

                    {result.map((segment, idx) => {
                      const start = timeToSeconds(segment.start);
                      const end = timeToSeconds(segment.end);
                      const duration = end - start;
                      const totalDuration = videoRef.current?.duration || 1;
                      const width = (duration / totalDuration) * 100;

                      return (
                        <div 
                          key={idx}
                          onClick={() => handleSegmentClick(segment.start)}
                          className={`h-16 rounded-xl border transition-all cursor-pointer flex flex-col justify-center px-3 min-w-[80px] relative group overflow-hidden ${
                            activeSegmentIndex === idx 
                              ? 'bg-emerald-500/20 border-emerald-500 shadow-[inset_0_0_20px_rgba(16,185,129,0.1)]' 
                              : 'bg-white/5 border-white/10 hover:bg-white/10'
                          }`}
                          style={{ width: `${width}%` }}
                        >
                          <div className="absolute inset-0 bg-gradient-to-r from-emerald-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                          <span className="text-[8px] font-mono font-bold truncate text-white/40 group-hover:text-white/80 transition-colors relative z-10">
                            {segment.translated}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Status Bar */}
      <footer className="h-8 border-t border-[#252529] bg-[#0C0C0E] flex items-center justify-between px-4 text-[8px] font-mono text-white/20 uppercase tracking-[0.2em] shrink-0">
        <div className="flex items-center gap-6">
          <span className="flex items-center gap-1.5"><div className="w-1 h-1 bg-emerald-500 rounded-full" /> Engine: Gemini Flash</span>
          <span className="flex items-center gap-1.5"><div className="w-1 h-1 bg-emerald-500 rounded-full" /> Status: {isProcessing ? 'Rendering' : 'Ready'}</span>
        </div>
        <div className="flex items-center gap-6">
          <span>FPS: 60.00</span>
          <span>Sample: 48kHz</span>
          <span>Bitrate: 12Mbps</span>
        </div>
      </footer>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
          height: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.05);
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 255, 255, 0.1);
        }
      `}</style>
    </div>
  );
}
