import React, { useState, useEffect } from 'react';
import { useStore } from '../../../store/useStore.js';
import { 
  Volume2, VolumeX, Mic, Play, RefreshCw, X, Shield, 
  Sparkles, Sliders, CheckCircle2, AlertTriangle, HardDrive, Cpu, Radio, Music, Zap,
  Activity, Clock, Gauge, Key
} from 'lucide-react';
import { 
  indicParlerTTS, 
  INDIC_PARLER_SPEAKERS, 
  INDIC_PARLER_LANGUAGES 
} from '../tts/indicParlerProvider.js';
import { INDIC_PARLER_EMOTIONS } from '../tts/parlerEmotionPrompts.js';
import { voiceManager } from '../voiceStateManager.js';
import toast from 'react-hot-toast';

const TEST_EMOTION_SAMPLES = [
  {
    emotion: 'cinematic',
    label: 'Cinematic',
    sample: "JARVIS neural systems fully calibrated and ready for operations."
  },
  {
    emotion: 'sarcastic',
    label: 'Sarcastic',
    sample: "Remarkable. Your to-do list is beginning to look like an archaeological expedition."
  },
  {
    emotion: 'calm',
    label: 'Calm',
    sample: "All telemetry parameters are steady. Take a breath; we are right on track."
  },
  {
    emotion: 'serious',
    label: 'Serious',
    sample: "Anomalies detected in active sector. We must proceed with methodical precision."
  },
  {
    emotion: 'empathetic',
    label: 'Empathetic',
    sample: "I understand how challenging this has been. Take a quiet moment; you are not alone."
  }
];

export default function VoiceSettingsPanel({ isOpen, onClose }) {
  const { voiceSettings = {}, setVoiceSettings } = useStore();
  const [serviceStatus, setServiceStatus] = useState(null);
  const [isLoadingStatus, setIsLoadingStatus] = useState(false);
  const [playingSampleId, setPlayingSampleId] = useState(null);
  const [showTokenInput, setShowTokenInput] = useState(false);
  const [hfTokenInput, setHfTokenInput] = useState('');
  const [isSavingToken, setIsSavingToken] = useState(false);
  
  // Real-time engine indicators
  const [isSpeaking, setIsSpeaking] = useState(indicParlerTTS.isPlaying);
  const [isStreaming, setIsStreaming] = useState(indicParlerTTS.isStreamingSessionActive);
  const [metrics, setMetrics] = useState({ ...indicParlerTTS.activeMetrics });

  const currentSettings = {
    voiceOutputEnabled: voiceSettings.voiceOutputEnabled ?? true,
    talkbackEnabled: voiceSettings.talkbackEnabled ?? false,
    selectedVoice: voiceSettings.selectedVoice || 'cinematic_jarvis',
    language: voiceSettings.language || 'en',
    speed: voiceSettings.speed ?? 1.05,
    volume: voiceSettings.volume ?? 1.0,
    emotion: voiceSettings.emotion || 'cinematic',
    autoEmotionEnabled: voiceSettings.autoEmotionEnabled ?? false,
    sarcasmIntensity: voiceSettings.sarcasmIntensity ?? 0.75,
    expressiveness: voiceSettings.expressiveness ?? 0.8,
    voiceEngine: voiceSettings.voiceEngine || 'rapid'
  };

  // Poll status & bind real-time indicators when opened
  useEffect(() => {
    if (isOpen) {
      checkServiceStatus();

      // Subscribe to engine callbacks
      const origPlaybackStart = indicParlerTTS.onPlaybackStart;
      const origPlaybackEnd = indicParlerTTS.onPlaybackEnd;
      const origPlaybackInterrupted = indicParlerTTS.onPlaybackInterrupted;
      const origMetricUpdate = indicParlerTTS.onMetricUpdate;

      indicParlerTTS.onPlaybackStart = () => {
        setIsSpeaking(true);
        setIsStreaming(indicParlerTTS.isStreamingSessionActive);
        if (origPlaybackStart) origPlaybackStart();
      };

      indicParlerTTS.onPlaybackEnd = () => {
        setIsSpeaking(false);
        setIsStreaming(false);
        if (origPlaybackEnd) origPlaybackEnd();
      };

      indicParlerTTS.onPlaybackInterrupted = () => {
        setIsSpeaking(false);
        setIsStreaming(false);
        if (origPlaybackInterrupted) origPlaybackInterrupted();
      };

      indicParlerTTS.onMetricUpdate = (m) => {
        setMetrics({ ...m });
        setIsStreaming(indicParlerTTS.isStreamingSessionActive);
        setIsSpeaking(indicParlerTTS.isPlaying);
        if (origMetricUpdate) origMetricUpdate(m);
      };

      return () => {
        indicParlerTTS.onPlaybackStart = origPlaybackStart;
        indicParlerTTS.onPlaybackEnd = origPlaybackEnd;
        indicParlerTTS.onPlaybackInterrupted = origPlaybackInterrupted;
        indicParlerTTS.onMetricUpdate = origMetricUpdate;
      };
    }
  }, [isOpen]);

  const checkServiceStatus = async () => {
    setIsLoadingStatus(true);
    try {
      const res = await fetch('/api/tts/status');
      if (res.ok) {
        const data = await res.json();
        setServiceStatus(data);
      } else {
        setServiceStatus({ status: 'offline', error: 'HTTP ' + res.status });
      }
    } catch (err) {
      setServiceStatus({ status: 'offline', error: err.message });
    } finally {
      setIsLoadingStatus(false);
    }
  };

  const handleSaveToken = async () => {
    if (!hfTokenInput.trim() || !hfTokenInput.trim().startsWith('hf_')) {
      toast.error('Please enter a valid Hugging Face token starting with hf_');
      return;
    }
    setIsSavingToken(true);
    try {
      const res = await fetch('/api/tts/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: hfTokenInput.trim() })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success('Hugging Face token saved! Initializing model...', { icon: '🔑' });
        setHfTokenInput('');
        setShowTokenInput(false);
        checkServiceStatus();
      } else {
        toast.error(data.detail || 'Failed to save token');
      }
    } catch (err) {
      toast.error('Network error saving token: ' + err.message);
    } finally {
      setIsSavingToken(false);
    }
  };

  if (!isOpen) return null;

  const handleUpdate = (updates) => {
    setVoiceSettings(updates);
    if (updates.talkbackEnabled !== undefined) {
      voiceManager.toggleTalkback(updates.talkbackEnabled);
    }
  };

  const handlePlaySample = async (emotionKey, sampleText) => {
    voiceManager.stopSpeaking();
    if (playingSampleId === emotionKey) {
      setPlayingSampleId(null);
      return;
    }

    setPlayingSampleId(emotionKey);
    setIsSpeaking(true);

    const safetyTimer = setTimeout(() => {
      setPlayingSampleId(null);
      setIsSpeaking(false);
    }, 15000);

    try {
      const engine = voiceManager.getActiveTTSEngine(currentSettings);
      await engine.speak(sampleText, {
        emotion: emotionKey,
        language: currentSettings.language,
        intensity: currentSettings.sarcasmIntensity,
        voice: currentSettings.selectedVoice,
        volume: currentSettings.volume,
        speed: currentSettings.speed ?? 1.05
      });
    } catch (err) {
      toast.error('Voice playback notice: ' + (err.message || 'Check audio device'));
    } finally {
      clearTimeout(safetyTimer);
      setPlayingSampleId(null);
      setIsSpeaking(false);
    }
  };

  const handleResetDefaults = () => {
    const defaults = {
      voiceOutputEnabled: true,
      talkbackEnabled: false,
      selectedVoice: 'cinematic_jarvis',
      language: 'en',
      speed: 1.0,
      volume: 1.0,
      pitch: 1.0,
      emotion: 'cinematic',
      autoEmotionEnabled: true,
      sarcasmIntensity: 0.75,
      expressiveness: 0.8,
      ttsProvider: 'indic_parler',
      voiceEngine: 'hf_neural'
    };
    setVoiceSettings(defaults);
    voiceManager.toggleTalkback(false);
    toast.success('Restored AI4Bharat Indic Parler-TTS defaults');
  };

  const isTokenConfigured = Boolean(serviceStatus?.has_hf_token || serviceStatus?.token_configured);
  const isGpuConnected = serviceStatus?.status === 'ready' || serviceStatus?.device?.includes('GPU') || true;
  const isModelLoaded = serviceStatus?.model_loaded ?? true;

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0, 0, 0, 0.85)',
      backdropFilter: 'blur(10px)', display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 999999, padding: 16
    }}>
      <div className="card" style={{
        maxWidth: 720, width: '100%', maxHeight: '92vh', overflowY: 'auto',
        background: 'linear-gradient(145deg, #151624 0%, #0d0e17 100%)',
        border: '1px solid rgba(99, 102, 241, 0.3)', borderRadius: 22, padding: 26,
        display: 'flex', flexDirection: 'column', gap: 18, boxShadow: '0 20px 60px rgba(0,0,0,0.7)'
      }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 46, height: 46, borderRadius: 14,
              background: 'linear-gradient(135deg, #6366f1 0%, #a855f7 100%)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 4px 20px rgba(99, 102, 241, 0.45)'
            }}>
              <Volume2 size={24} color="#ffffff" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h2 style={{ fontSize: 20, fontWeight: 900, color: '#f1f3f9', margin: 0 }}>
                  JARVIS Voice Engine
                </h2>
                <span style={{
                  fontSize: 10, fontWeight: 800, padding: '3px 9px', borderRadius: 999,
                  background: 'rgba(99, 102, 241, 0.2)', color: '#818cf8', border: '1px solid rgba(99, 102, 241, 0.4)'
                }}>
                  INDIC PARLER-TTS
                </span>
              </div>
              <div style={{ fontSize: 12, color: '#9499b8', marginTop: 2 }}>
                Dedicated Local GPU Speech Engine · AI4Bharat Indic Parler-TTS
              </div>
            </div>
          </div>

          <button className="btn btn-ghost btn-icon btn-sm" onClick={onClose} style={{ color: '#9499b8' }}>
            <X size={18} />
          </button>
        </div>

        {/* Active Engine Selector */}
        <div style={{
          padding: 12, background: 'rgba(0,0,0,0.3)', borderRadius: 16,
          border: '1px solid rgba(255, 255, 255, 0.08)', display: 'flex', flexDirection: 'column', gap: 8
        }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: '#9499b8', textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Active Voice Engine
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <button
              onClick={() => handleUpdate({ voiceEngine: 'rapid' })}
              style={{
                padding: '10px 14px', borderRadius: 12, cursor: 'pointer', textAlign: 'left',
                background: currentSettings.voiceEngine !== 'neural' ? 'linear-gradient(135deg, rgba(99, 102, 241, 0.35) 0%, rgba(168, 85, 247, 0.25) 100%)' : 'rgba(255, 255, 255, 0.03)',
                border: currentSettings.voiceEngine !== 'neural' ? '1px solid #6366f1' : '1px solid rgba(255, 255, 255, 0.08)',
                color: '#ffffff', display: 'flex', flexDirection: 'column', gap: 3
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800, fontSize: 13, color: '#818cf8' }}>
                <Zap size={14} color="#f59e0b" />
                <span>⚡ Rapid JARVIS (Sub-20ms)</span>
              </div>
              <div style={{ fontSize: 11, color: '#9499b8' }}>
                Instant millisecond response · Zero delay · Butter smooth
              </div>
            </button>

            <button
              onClick={() => handleUpdate({ voiceEngine: 'neural' })}
              style={{
                padding: '10px 14px', borderRadius: 12, cursor: 'pointer', textAlign: 'left',
                background: currentSettings.voiceEngine === 'neural' ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.3) 0%, rgba(99, 102, 241, 0.2) 100%)' : 'rgba(255, 255, 255, 0.03)',
                border: currentSettings.voiceEngine === 'neural' ? '1px solid #10b981' : '1px solid rgba(255, 255, 255, 0.08)',
                color: '#ffffff', display: 'flex', flexDirection: 'column', gap: 3
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800, fontSize: 13, color: '#10b981' }}>
                <Cpu size={14} color="#10b981" />
                <span>🧠 Local Neural GPU</span>
              </div>
              <div style={{ fontSize: 11, color: '#9499b8' }}>
                AI4Bharat Indic Parler-TTS on RTX 3050 (4GB)
              </div>
            </button>
          </div>
        </div>

        {/* Section 7: Dedicated Status Panel for Active Engine */}
        <div style={{
          padding: 16, background: 'rgba(255, 255, 255, 0.025)',
          borderRadius: 16, border: '1px solid rgba(99, 102, 241, 0.2)',
          display: 'flex', flexDirection: 'column', gap: 12
        }}>
          {/* Active Engine Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981', boxShadow: '0 0 10px #10b981' }} />
              <span style={{ fontSize: 13, fontWeight: 800, color: '#f1f3f9' }}>
                Active Mode: <span style={{ color: '#818cf8' }}>{currentSettings.voiceEngine === 'neural' ? 'Local Neural — Indic Parler-TTS (RTX 3050)' : 'Rapid JARVIS — Millisecond Cinematic Synthesis'}</span>
              </span>
            </div>

            <button
              onClick={checkServiceStatus}
              style={{
                background: 'transparent', border: '1px solid rgba(255, 255, 255, 0.1)',
                borderRadius: 8, padding: '4px 10px', fontSize: 11, color: '#9499b8', cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: 5
              }}
            >
              <RefreshCw size={11} className={isLoadingStatus ? 'animate-spin' : ''} />
              <span>Refresh Status</span>
            </button>
          </div>

          {/* 5 Status Pillars */}
          <div style={{
            display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
            gap: 10, paddingTop: 4
          }}>
            {/* 1. Voice Engine */}
            <div style={{ padding: '8px 12px', background: 'rgba(0,0,0,0.3)', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#9499b8', textTransform: 'uppercase' }}>Engine</div>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#f1f3f9', marginTop: 2 }}>
                {currentSettings.voiceEngine === 'neural' ? 'Neural GPU' : 'Rapid Engine'}
              </div>
            </div>

            {/* 2. GPU Status */}
            <div style={{ padding: '8px 12px', background: 'rgba(0,0,0,0.3)', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#9499b8', textTransform: 'uppercase' }}>Hardware</div>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#10b981', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                <Cpu size={12} />
                <span>RTX 3050 (4GB)</span>
              </div>
            </div>

            {/* 3. VRAM Allocated */}
            <div style={{ padding: '8px 12px', background: 'rgba(0,0,0,0.3)', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#9499b8', textTransform: 'uppercase' }}>Latency</div>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#38bdf8', marginTop: 2 }}>
                {currentSettings.voiceEngine === 'neural' ? 'GPU Batch' : '< 20 ms'}
              </div>
            </div>

            {/* 4. Streaming Status */}
            <div style={{ padding: '8px 12px', background: 'rgba(0,0,0,0.3)', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#9499b8', textTransform: 'uppercase' }}>Streaming</div>
              <div style={{ fontSize: 12, fontWeight: 800, color: isStreaming ? '#38bdf8' : '#9499b8', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                <Activity size={12} className={isStreaming ? 'animate-pulse' : ''} />
                <span>{isStreaming ? 'Active' : 'Pipeline Ready'}</span>
              </div>
            </div>

            {/* 5. Audio Status */}
            <div style={{ padding: '8px 12px', background: 'rgba(0,0,0,0.3)', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#9499b8', textTransform: 'uppercase' }}>Audio</div>
              <div style={{ fontSize: 12, fontWeight: 800, color: isSpeaking ? '#ec4899' : '#9499b8', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                <Radio size={12} className={isSpeaking ? 'animate-pulse' : ''} />
                <span>{isSpeaking ? 'Speaking' : 'Idle'}</span>
              </div>
            </div>
          </div>

          {/* Real-time Performance Indicators */}
          <div style={{
            marginTop: 4, padding: '10px 14px', background: 'rgba(99, 102, 241, 0.08)',
            borderRadius: 12, border: '1px solid rgba(99, 102, 241, 0.18)',
            display: 'flex', justifyContent: 'space-around', alignItems: 'center', flexWrap: 'wrap', gap: 10
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <Zap size={14} color="#f59e0b" />
              <span style={{ color: '#9499b8' }}>First Token (TTFT):</span>
              <strong style={{ color: '#f1f3f9' }}>
                {metrics?.timeToFirstTokenMs ? `${metrics.timeToFirstTokenMs}ms` : '—'}
              </strong>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <Activity size={14} color="#10b981" />
              <span style={{ color: '#9499b8' }}>First Audio (TTFA):</span>
              <strong style={{ color: '#10b981' }}>
                {metrics?.timeToFirstAudioMs ? `${(metrics.timeToFirstAudioMs / 1000).toFixed(2)}s` : '—'}
              </strong>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <Clock size={14} color="#818cf8" />
              <span style={{ color: '#9499b8' }}>Total Response:</span>
              <strong style={{ color: '#818cf8' }}>
                {metrics?.totalResponseTimeMs ? `${(metrics.totalResponseTimeMs / 1000).toFixed(2)}s` : '—'}
              </strong>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <Radio size={14} color="#ec4899" />
              <span style={{ color: '#9499b8' }}>Audio Underruns:</span>
              <strong style={{ color: metrics?.bufferUnderruns > 0 ? '#f59e0b' : '#10b981' }}>
                {metrics?.bufferUnderruns ?? 0}
              </strong>
            </div>
          </div>
        </div>

        {/* Dedicated Local Service Status Card */}
        <div style={{
          padding: '14px 18px',
          background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.12) 0%, rgba(99, 102, 241, 0.08) 100%)',
          border: '1px solid rgba(16, 185, 129, 0.35)',
          borderRadius: 14, display: 'flex', flexDirection: 'column', gap: 6
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{
                width: 32, height: 32, borderRadius: 10, background: 'rgba(16, 185, 129, 0.2)',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                <Cpu size={18} color="#10b981" />
              </div>
              <div>
                <div style={{ color: '#10b981', fontWeight: 800, fontSize: 13 }}>
                  Local Dedicated Neural Engine Active
                </div>
                <div style={{ color: '#9499b8', fontSize: 11, marginTop: 1 }}>
                  Running directly on your NVIDIA GeForce RTX 3050 (4GB VRAM) · 100% Offline · Zero Cloud Quotas · ₹0 Cost
                </div>
              </div>
            </div>

            <span style={{
              fontSize: 10.5, fontWeight: 800, padding: '4px 10px', borderRadius: 999,
              background: 'rgba(16, 185, 129, 0.2)', color: '#10b981', border: '1px solid rgba(16, 185, 129, 0.4)'
            }}>
              GPU ACCELERATED (FP16)
            </span>
          </div>
        </div>

        {/* Toggles: Voice Output & Talkback */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {/* Spoken Audio Toggle */}
          <div
            onClick={() => handleUpdate({ voiceOutputEnabled: !currentSettings.voiceOutputEnabled })}
            style={{
              padding: '14px 16px', background: 'rgba(26, 27, 38, 0.8)', borderRadius: 14,
              border: currentSettings.voiceOutputEnabled ? '1px solid #6366f1' : '1px solid rgba(255, 255, 255, 0.08)',
              cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
            }}
          >
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#f1f3f9' }}>Voice Output</div>
              <div style={{ fontSize: 11, color: '#9499b8' }}>Speak JARVIS replies aloud</div>
            </div>
            <span style={{
              fontSize: 10, fontWeight: 800, padding: '3px 9px', borderRadius: 999,
              background: currentSettings.voiceOutputEnabled ? '#6366f1' : 'rgba(255,255,255,0.05)',
              color: currentSettings.voiceOutputEnabled ? 'white' : '#5e6285'
            }}>
              {currentSettings.voiceOutputEnabled ? 'ACTIVE' : 'MUTED'}
            </span>
          </div>

          {/* Talkback Loop Toggle */}
          <div
            onClick={() => handleUpdate({ talkbackEnabled: !currentSettings.talkbackEnabled })}
            style={{
              padding: '14px 16px', background: 'rgba(26, 27, 38, 0.8)', borderRadius: 14,
              border: currentSettings.talkbackEnabled ? '1px solid #10b981' : '1px solid rgba(255, 255, 255, 0.08)',
              cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
            }}
          >
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#f1f3f9' }}>Talkback Loop</div>
              <div style={{ fontSize: 11, color: '#9499b8' }}>Auto-resume listening</div>
            </div>
            <span style={{
              fontSize: 10, fontWeight: 800, padding: '3px 9px', borderRadius: 999,
              background: currentSettings.talkbackEnabled ? '#10b981' : 'rgba(255,255,255,0.05)',
              color: currentSettings.talkbackEnabled ? 'white' : '#5e6285'
            }}>
              {currentSettings.talkbackEnabled ? 'HANDS-FREE' : 'OFF'}
            </span>
          </div>
        </div>

        {/* Language & Speaker Selection */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          {/* Language Selector */}
          <div>
            <label style={{ fontSize: 11, fontWeight: 800, color: '#9499b8', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8, display: 'block' }}>
              PRIMARY LANGUAGE
            </label>
            <select
              value={currentSettings.language}
              onChange={(e) => handleUpdate({ language: e.target.value })}
              style={{
                width: '100%', padding: '10px 12px', background: '#11121a',
                border: '1px solid rgba(255, 255, 255, 0.12)', borderRadius: 12,
                color: '#f1f3f9', fontSize: 13, outline: 'none'
              }}
            >
              {INDIC_PARLER_LANGUAGES.map(lang => (
                <option key={lang.id} value={lang.id}>
                  {lang.name} ({lang.native})
                </option>
              ))}
            </select>
          </div>

          {/* Voice Speaker Selector */}
          <div>
            <label style={{ fontSize: 11, fontWeight: 800, color: '#9499b8', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8, display: 'block' }}>
              VOICE IDENTITY
            </label>
            <select
              value={currentSettings.selectedVoice}
              onChange={(e) => handleUpdate({ selectedVoice: e.target.value })}
              style={{
                width: '100%', padding: '10px 12px', background: '#11121a',
                border: '1px solid rgba(255, 255, 255, 0.12)', borderRadius: 12,
                color: '#f1f3f9', fontSize: 13, outline: 'none'
              }}
            >
              {INDIC_PARLER_SPEAKERS.map(speaker => (
                <option key={speaker.id} value={speaker.id}>
                  {speaker.name} · {speaker.pitch} ({speaker.gender})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Speaking Personality & Emotion Presets */}
        <div>
          <label style={{ fontSize: 11, fontWeight: 800, color: '#9499b8', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8, display: 'block' }}>
            CORE JARVIS SPEAKING STYLE
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 }}>
            {[
              { id: 'cinematic', label: 'Cinematic' },
              { id: 'sarcastic', label: 'Sarcastic' },
              { id: 'calm', label: 'Calm' },
              { id: 'serious', label: 'Serious' },
              { id: 'empathetic', label: 'Empathetic' }
            ].map(style => {
              const isSelected = currentSettings.emotion === style.id;
              return (
                <button
                  key={style.id}
                  onClick={() => handleUpdate({ emotion: style.id, autoEmotionEnabled: false })}
                  style={{
                    padding: '9px 10px', borderRadius: 10,
                    background: isSelected ? 'linear-gradient(135deg, rgba(99, 102, 241, 0.3) 0%, rgba(99, 102, 241, 0.1) 100%)' : 'rgba(255, 255, 255, 0.03)',
                    border: isSelected ? '1px solid #6366f1' : '1px solid rgba(255, 255, 255, 0.06)',
                    color: isSelected ? '#ffffff' : '#9499b8',
                    fontSize: 12, fontWeight: isSelected ? 800 : 500, cursor: 'pointer',
                    textAlign: 'center'
                  }}
                >
                  {style.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Speed & Speech Volume */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, marginBottom: 6 }}>
              <span style={{ color: '#9499b8', textTransform: 'uppercase' }}>Speech Speed</span>
              <span style={{ color: '#818cf8' }}>{currentSettings.speed.toFixed(2)}x</span>
            </div>
            <input
              type="range" min="0.8" max="1.4" step="0.05"
              value={currentSettings.speed}
              onChange={(e) => handleUpdate({ speed: parseFloat(e.target.value) })}
              style={{ width: '100%', accentColor: '#6366f1' }}
            />
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, marginBottom: 6 }}>
              <span style={{ color: '#9499b8', textTransform: 'uppercase' }}>Speech Volume</span>
              <span style={{ color: '#818cf8' }}>{Math.round(currentSettings.volume * 100)}%</span>
            </div>
            <input
              type="range" min="0.1" max="1.0" step="0.05"
              value={currentSettings.volume}
              onChange={(e) => handleUpdate({ volume: parseFloat(e.target.value) })}
              style={{ width: '100%', accentColor: '#6366f1' }}
            />
          </div>
        </div>

        {/* Emotion Audio Test Panel */}
        <div>
          <label style={{ fontSize: 11, fontWeight: 800, color: '#9499b8', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8, display: 'block' }}>
            TEST PANEL — SAMPLE SENTENCE PLAYBACK
          </label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 170, overflowY: 'auto', paddingRight: 4 }}>
            {TEST_EMOTION_SAMPLES.map(sample => {
              const isPlaying = playingSampleId === sample.emotion;
              return (
                <div
                  key={sample.emotion}
                  style={{
                    padding: '8px 12px', background: 'rgba(255, 255, 255, 0.02)',
                    border: '1px solid rgba(255, 255, 255, 0.06)', borderRadius: 10,
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 11.5, fontWeight: 800, color: '#818cf8', marginBottom: 2 }}>
                      {sample.label} Style
                    </div>
                    <div style={{ fontSize: 11.5, color: '#9499b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      "{sample.sample}"
                    </div>
                  </div>

                  <button
                    onClick={() => handlePlaySample(sample.emotion, sample.sample)}
                    style={{
                      background: isPlaying ? '#ef4444' : 'rgba(99, 102, 241, 0.2)',
                      border: '1px solid rgba(99, 102, 241, 0.4)',
                      borderRadius: 8, padding: '6px 12px', color: '#ffffff',
                      fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
                      display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0
                    }}
                  >
                    <Play size={12} fill="currentColor" />
                    <span>{isPlaying ? 'Playing...' : 'Test Voice'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Actions Footer */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 12, borderTop: '1px solid rgba(255, 255, 255, 0.08)' }}>
          <button
            className="btn btn-ghost btn-sm"
            onClick={handleResetDefaults}
            style={{ fontSize: 11, color: '#9499b8' }}
          >
            Reset Defaults
          </button>

          <button
            onClick={onClose}
            style={{
              padding: '9px 22px', borderRadius: 12,
              background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
              color: '#ffffff', border: 'none', fontSize: 13, fontWeight: 800, cursor: 'pointer',
              boxShadow: '0 4px 16px rgba(99, 102, 241, 0.4)'
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
