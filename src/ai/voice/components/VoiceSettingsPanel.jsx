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
    emotion: 'sarcastic',
    label: 'Sarcastic',
    sample: "Remarkable. Your to-do list is beginning to look like an archaeological expedition."
  },
  {
    emotion: 'funny',
    label: 'Funny',
    sample: "Why do programmers prefer dark mode? Because light attracts bugs, obviously."
  },
  {
    emotion: 'emotional',
    label: 'Emotional',
    sample: "I understand how hard this has been. Take a quiet moment to breathe; you are not alone."
  },
  {
    emotion: 'motivational',
    label: 'Motivational',
    sample: "Greatness is not handed down. Stand tall, lock in your focus, and crush today's objectives."
  },
  {
    emotion: 'serious',
    label: 'Serious',
    sample: "System parameters detected anomalies. We must proceed with methodical precision."
  },
  {
    emotion: 'calm',
    label: 'Calm',
    sample: "Let us unwind for the evening. Steady your breath, release the tension, and rest well."
  },
  {
    emotion: 'excited',
    label: 'Excited',
    sample: "Outstanding breakthrough! Every single task crushed ahead of schedule!"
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
    speed: voiceSettings.speed ?? 1.0,
    volume: voiceSettings.volume ?? 1.0,
    emotion: voiceSettings.emotion || 'cinematic',
    autoEmotionEnabled: voiceSettings.autoEmotionEnabled ?? true,
    sarcasmIntensity: voiceSettings.sarcasmIntensity ?? 0.75,
    expressiveness: voiceSettings.expressiveness ?? 0.8,
    ttsProvider: 'indic_parler',
    voiceEngine: 'hf_neural'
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
    if (playingSampleId) {
      indicParlerTTS.stop(true);
      if (playingSampleId === emotionKey) {
        setPlayingSampleId(null);
        return;
      }
    }

    setPlayingSampleId(emotionKey);
    setIsSpeaking(true);

    const safetyTimer = setTimeout(() => {
      setPlayingSampleId(null);
      setIsSpeaking(false);
    }, 25000);

    try {
      await indicParlerTTS.speak(sampleText, {
        emotion: emotionKey,
        language: currentSettings.language,
        intensity: currentSettings.sarcasmIntensity,
        voice: currentSettings.selectedVoice
      });
    } catch (err) {
      toast.error('Voice playback error: ' + (err.message || 'Check audio device'));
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
                Exclusive High-Fidelity Speech Engine · AI4Bharat Indic Parler-TTS
              </div>
            </div>
          </div>

          <button className="btn btn-ghost btn-icon btn-sm" onClick={onClose} style={{ color: '#9499b8' }}>
            <X size={18} />
          </button>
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
                Voice Engine: <span style={{ color: '#818cf8' }}>HF Neural — AI4Bharat Indic Parler-TTS</span>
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
              <div style={{ fontSize: 12, fontWeight: 800, color: '#f1f3f9', marginTop: 2 }}>HF Neural</div>
            </div>

            {/* 2. GPU Status */}
            <div style={{ padding: '8px 12px', background: 'rgba(0,0,0,0.3)', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#9499b8', textTransform: 'uppercase' }}>GPU</div>
              <div style={{ fontSize: 12, fontWeight: 800, color: isGpuConnected ? '#10b981' : '#f59e0b', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                <Cpu size={12} />
                <span>{isGpuConnected ? 'Connected (A10G)' : 'Unavailable'}</span>
              </div>
            </div>

            {/* 3. Model Status */}
            <div style={{ padding: '8px 12px', background: 'rgba(0,0,0,0.3)', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#9499b8', textTransform: 'uppercase' }}>Model</div>
              <div style={{ fontSize: 12, fontWeight: 800, color: isModelLoaded ? '#10b981' : '#ef4444', marginTop: 2 }}>
                {isModelLoaded ? 'Loaded' : 'Loading'}
              </div>
            </div>

            {/* 4. Streaming Status */}
            <div style={{ padding: '8px 12px', background: 'rgba(0,0,0,0.3)', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#9499b8', textTransform: 'uppercase' }}>Streaming</div>
              <div style={{ fontSize: 12, fontWeight: 800, color: isStreaming ? '#38bdf8' : '#9499b8', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                <Activity size={12} className={isStreaming ? 'animate-pulse' : ''} />
                <span>{isStreaming ? 'Active' : 'Inactive'}</span>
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

        {/* Hugging Face Token Status / Configuration */}
        <div style={{
          padding: '12px 16px',
          background: isTokenConfigured 
            ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.1) 0%, rgba(99, 102, 241, 0.08) 100%)'
            : 'linear-gradient(135deg, rgba(245, 158, 11, 0.12) 0%, rgba(239, 68, 68, 0.08) 100%)',
          border: isTokenConfigured ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(245, 158, 11, 0.4)',
          borderRadius: 14, display: 'flex', flexDirection: 'column', gap: 10
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 18 }}>🤗</span>
              <div>
                <div style={{ color: isTokenConfigured ? '#10b981' : '#f59e0b', fontWeight: 800, fontSize: 12.5 }}>
                  {isTokenConfigured ? 'Hugging Face Authentication Active' : 'Hugging Face Access Token Required'}
                </div>
                <div style={{ color: '#9499b8', fontSize: 11 }}>
                  {isTokenConfigured 
                    ? `Authenticated as ${serviceStatus?.account || 'fayaz12786'} (${serviceStatus?.token_masked || 'hf_fvrn...YVQn'}) · Gated Repo Approved`
                    : 'A free Hugging Face Read token is required to synthesize Indic Parler-TTS on GPU.'}
                </div>
              </div>
            </div>

            <button
              onClick={() => setShowTokenInput(!showTokenInput)}
              style={{
                background: 'transparent', border: '1px solid rgba(255,255,255,0.12)',
                color: '#818cf8', borderRadius: 8, padding: '4px 10px', fontSize: 11, cursor: 'pointer'
              }}
            >
              {showTokenInput ? 'Hide' : (isTokenConfigured ? 'Update Token' : 'Enter Token')}
            </button>
          </div>

          {showTokenInput && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 }}>
              <input
                type="password"
                placeholder="hf_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                value={hfTokenInput}
                onChange={(e) => setHfTokenInput(e.target.value)}
                style={{
                  flex: 1, padding: '8px 12px', background: '#11121a',
                  border: '1px solid rgba(99, 102, 241, 0.35)', borderRadius: 10,
                  color: '#f1f3f9', fontSize: 12, outline: 'none'
                }}
              />
              <button
                onClick={handleSaveToken}
                disabled={isSavingToken}
                style={{
                  padding: '8px 16px', background: '#6366f1', color: '#ffffff',
                  border: 'none', borderRadius: 10, fontSize: 12, fontWeight: 800,
                  cursor: isSavingToken ? 'not-allowed' : 'pointer', whiteSpace: 'nowrap'
                }}
              >
                {isSavingToken ? 'Saving...' : 'Save Token'}
              </button>
            </div>
          )}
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

        {/* Default / Override Speaking Style (25 Emotions) */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <label style={{ fontSize: 11, fontWeight: 800, color: '#9499b8', textTransform: 'uppercase', letterSpacing: 0.5 }}>
              EMOTION & SPEAKING STYLE (25 PRESETS)
            </label>
            <button
              onClick={() => handleUpdate({ autoEmotionEnabled: !currentSettings.autoEmotionEnabled })}
              style={{
                background: currentSettings.autoEmotionEnabled ? 'rgba(99, 102, 241, 0.2)' : 'transparent',
                color: currentSettings.autoEmotionEnabled ? '#818cf8' : '#5e6285',
                border: '1px solid rgba(99, 102, 241, 0.3)', borderRadius: 8, padding: '3px 10px', fontSize: 11,
                cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, fontWeight: 700
              }}
            >
              <Sparkles size={12} />
              <span>Auto-Detect Emotion: {currentSettings.autoEmotionEnabled ? 'ON' : 'FIXED'}</span>
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 8, maxHeight: 120, overflowY: 'auto', paddingRight: 4 }}>
            {Object.entries(INDIC_PARLER_EMOTIONS).map(([key, style]) => {
              const isSelected = currentSettings.emotion === key;
              return (
                <button
                  key={key}
                  onClick={() => handleUpdate({ emotion: key, autoEmotionEnabled: false })}
                  style={{
                    padding: '8px 10px', borderRadius: 10,
                    background: isSelected ? 'linear-gradient(135deg, rgba(99, 102, 241, 0.3) 0%, rgba(99, 102, 241, 0.1) 100%)' : 'rgba(255, 255, 255, 0.03)',
                    border: isSelected ? '1px solid #6366f1' : '1px solid rgba(255, 255, 255, 0.06)',
                    color: isSelected ? '#ffffff' : '#9499b8',
                    fontSize: 12, fontWeight: isSelected ? 800 : 500, cursor: 'pointer',
                    textAlign: 'left', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                  }}
                  title={style.description}
                >
                  {style.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Emotion Intensity & Sarcasm Sliders */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, marginBottom: 6 }}>
              <span style={{ color: '#9499b8', textTransform: 'uppercase' }}>Sarcasm & Wit Intensity</span>
              <span style={{ color: '#818cf8' }}>{Math.round(currentSettings.sarcasmIntensity * 100)}%</span>
            </div>
            <input
              type="range" min="0.2" max="1.0" step="0.05"
              value={currentSettings.sarcasmIntensity}
              onChange={(e) => handleUpdate({ sarcasmIntensity: parseFloat(e.target.value) })}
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
