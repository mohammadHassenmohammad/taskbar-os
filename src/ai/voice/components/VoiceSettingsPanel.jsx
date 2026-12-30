import React, { useState, useEffect } from 'react';
import { Icon } from '../../../components/common/Icon';
import { useStore } from '../../../store/useStore.js';
import { 
  Volume2, VolumeX, Mic, Play, X, 
  Sparkles, Sliders, CheckCircle2, Radio, Zap,
  Activity, Clock, Gauge
} from '../../../components/common/icons';
import { rapidJarvisTTS, RAPID_JARVIS_STYLES } from '../tts/rapidJarvisProvider.js';
import { voiceManager } from '../voiceStateManager.js';
import toast from 'react-hot-toast';

const TEST_EXPRESSIVE_SAMPLES = [
  {
    id: 'conversational',
    label: 'Conversational',
    sample: "Good evening. All systems are operating smoothly. How can I assist you with your targets today?"
  },
  {
    id: 'witty',
    label: 'Witty & Sarcastic',
    sample: "Remarkable. Your to-do list is beginning to look like an archaeological expedition."
  },
  {
    id: 'calm',
    label: 'Calm & Reassuring',
    sample: "All telemetry parameters are steady. Take a breath; you are right on track."
  },
  {
    id: 'tactical',
    label: 'Tactical Command',
    sample: "Focus protocol initiated. Two critical tasks remaining for this sprint; let's execute."
  },
  {
    id: 'cinematic',
    label: 'Cinematic Classic',
    sample: "JARVIS neural core online. Standing by for your instructions."
  }
];

export default function VoiceSettingsPanel({ isOpen, onClose }) {
  const { voiceSettings = {}, setVoiceSettings } = useStore();
  const [playingSampleId, setPlayingSampleId] = useState(null);
  const [availableVoices, setAvailableVoices] = useState([]);
  
  // Real-time engine indicators
  const [isSpeaking, setIsSpeaking] = useState(rapidJarvisTTS.isPlaying);
  const [isStreaming, setIsStreaming] = useState(rapidJarvisTTS.isStreamingSessionActive);
  const [metrics, setMetrics] = useState({ ...rapidJarvisTTS.activeMetrics });

  const currentSettings = {
    voiceOutputEnabled: voiceSettings.voiceOutputEnabled ?? true,
    talkbackEnabled: voiceSettings.talkbackEnabled ?? false,
    selectedVoice: voiceSettings.selectedVoice || 'cinematic_jarvis',
    language: voiceSettings.language || 'en',
    speed: voiceSettings.speed ?? 1.02,
    pitch: voiceSettings.pitch ?? 0.98,
    volume: voiceSettings.volume ?? 1.0,
    emotion: voiceSettings.emotion || 'conversational',
    expressiveness: voiceSettings.expressiveness ?? 1.0,
    voiceEngine: 'rapid'
  };

  // Bind real-time indicators and load system voices
  useEffect(() => {
    if (isOpen) {
      setAvailableVoices(rapidJarvisTTS.getAvailableVoices());

      const origPlaybackStart = rapidJarvisTTS.onPlaybackStart;
      const origPlaybackEnd = rapidJarvisTTS.onPlaybackEnd;
      const origPlaybackInterrupted = rapidJarvisTTS.onPlaybackInterrupted;
      const origMetricUpdate = rapidJarvisTTS.onMetricUpdate;

      rapidJarvisTTS.onPlaybackStart = () => {
        setIsSpeaking(true);
        setIsStreaming(rapidJarvisTTS.isStreamingSessionActive);
        if (origPlaybackStart) origPlaybackStart();
      };

      rapidJarvisTTS.onPlaybackEnd = () => {
        setIsSpeaking(false);
        setIsStreaming(false);
        if (origPlaybackEnd) origPlaybackEnd();
      };

      rapidJarvisTTS.onPlaybackInterrupted = () => {
        setIsSpeaking(false);
        setIsStreaming(false);
        if (origPlaybackInterrupted) origPlaybackInterrupted();
      };

      rapidJarvisTTS.onMetricUpdate = (m) => {
        setMetrics({ ...m });
        setIsStreaming(rapidJarvisTTS.isStreamingSessionActive);
        setIsSpeaking(rapidJarvisTTS.isPlaying);
        if (origMetricUpdate) origMetricUpdate(m);
      };

      return () => {
        rapidJarvisTTS.onPlaybackStart = origPlaybackStart;
        rapidJarvisTTS.onPlaybackEnd = origPlaybackEnd;
        rapidJarvisTTS.onPlaybackInterrupted = origPlaybackInterrupted;
        rapidJarvisTTS.onMetricUpdate = origMetricUpdate;
      };
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleUpdate = (updates) => {
    setVoiceSettings(updates);
    if (updates.talkbackEnabled !== undefined) {
      voiceManager.toggleTalkback(updates.talkbackEnabled);
    }
  };

  const handlePlaySample = async (styleId, sampleText) => {
    voiceManager.stopSpeaking();
    if (playingSampleId === styleId) {
      setPlayingSampleId(null);
      return;
    }

    setPlayingSampleId(styleId);
    setIsSpeaking(true);

    const safetyTimer = setTimeout(() => {
      setPlayingSampleId(null);
      setIsSpeaking(false);
    }, 12000);

    try {
      await rapidJarvisTTS.speak(sampleText, {
        style: styleId,
        language: currentSettings.language,
        voice: currentSettings.selectedVoice,
        volume: currentSettings.volume,
        speed: currentSettings.speed,
        pitch: currentSettings.pitch,
        expressiveness: currentSettings.expressiveness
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
      speed: 1.02,
      pitch: 0.98,
      volume: 1.0,
      emotion: 'conversational',
      expressiveness: 1.0,
      voiceEngine: 'rapid'
    };
    setVoiceSettings(defaults);
    voiceManager.toggleTalkback(false);
    toast.success('Restored Expressive JARVIS voice defaults');
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0, 0, 0, 0.85)',
      backdropFilter: 'blur(10px)', display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 999999, padding: 16
    }}>
      <div className="card" style={{
        maxWidth: 680, width: '100%', maxHeight: '92vh', overflowY: 'auto',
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
                  ⚡ RAPID & EXPRESSIVE
                </span>
              </div>
              <div style={{ fontSize: 12, color: '#9499b8', marginTop: 2 }}>
                Sub-20ms Instant Speech Synthesis · Cinematic Conversational Prosody
              </div>
            </div>
          </div>

          <button className="btn btn-ghost btn-icon btn-sm" onClick={onClose} style={{ color: '#9499b8' }}>
            <X size={18} />
          </button>
        </div>

        {/* Real-time Latency & Performance Dashboard */}
        <div style={{
          padding: 16, background: 'rgba(255, 255, 255, 0.025)',
          borderRadius: 16, border: '1px solid rgba(99, 102, 241, 0.2)',
          display: 'flex', flexDirection: 'column', gap: 12
        }}>
          {/* Status Indicators */}
          <div style={{
            display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 10
          }}>
            <div style={{ padding: '8px 12px', background: 'rgba(0,0,0,0.3)', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#9499b8', textTransform: 'uppercase' }}>Engine</div>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#818cf8', marginTop: 2 }}>Rapid JARVIS</div>
            </div>

            <div style={{ padding: '8px 12px', background: 'rgba(0,0,0,0.3)', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#9499b8', textTransform: 'uppercase' }}>Latency</div>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#10b981', marginTop: 2 }}>&lt; 20 ms</div>
            </div>

            <div style={{ padding: '8px 12px', background: 'rgba(0,0,0,0.3)', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#9499b8', textTransform: 'uppercase' }}>Streaming</div>
              <div style={{ fontSize: 12, fontWeight: 800, color: isStreaming ? '#38bdf8' : '#9499b8', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                <Activity size={12} className={isStreaming ? 'animate-pulse' : ''} />
                <span>{isStreaming ? 'Active' : 'Ready'}</span>
              </div>
            </div>

            <div style={{ padding: '8px 12px', background: 'rgba(0,0,0,0.3)', borderRadius: 10, border: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#9499b8', textTransform: 'uppercase' }}>Audio</div>
              <div style={{ fontSize: 12, fontWeight: 800, color: isSpeaking ? '#ec4899' : '#9499b8', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                <Radio size={12} className={isSpeaking ? 'animate-pulse' : ''} />
                <span>{isSpeaking ? 'Speaking' : 'Idle'}</span>
              </div>
            </div>
          </div>

          {/* TTFT & TTFA Real-time Metrics */}
          <div style={{
            padding: '10px 14px', background: 'rgba(99, 102, 241, 0.08)',
            borderRadius: 12, border: '1px solid rgba(99, 102, 241, 0.18)',
            display: 'flex', justifyContent: 'space-around', alignItems: 'center', flexWrap: 'wrap', gap: 10
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <Zap size={14} color="#f59e0b" />
              <span style={{ color: '#9499b8' }}>First Token:</span>
              <strong style={{ color: '#f1f3f9' }}>
                {metrics?.timeToFirstTokenMs ? `${metrics.timeToFirstTokenMs}ms` : '—'}
              </strong>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <Activity size={14} color="#10b981" />
              <span style={{ color: '#9499b8' }}>First Audio:</span>
              <strong style={{ color: '#10b981' }}>
                {metrics?.timeToFirstAudioMs ? `${metrics.timeToFirstAudioMs}ms` : '—'}
              </strong>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <Sparkles size={14} color="#818cf8" />
              <span style={{ color: '#9499b8' }}>Style:</span>
              <strong style={{ color: '#818cf8' }}>
                {RAPID_JARVIS_STYLES[currentSettings.emotion]?.name || 'Conversational'}
              </strong>
            </div>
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

        {/* Expressive Speaking Style Presets */}
        <div>
          <label style={{ fontSize: 11, fontWeight: 800, color: '#9499b8', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8, display: 'block' }}>
            CONVERSATIONAL & EXPRESSIVE SPEAKING STYLE
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8 }}>
            {Object.values(RAPID_JARVIS_STYLES).map(style => {
              const isSelected = currentSettings.emotion === style.id;
              return (
                <button
                  key={style.id}
                  onClick={() => handleUpdate({ emotion: style.id })}
                  style={{
                    padding: '10px 12px', borderRadius: 12,
                    background: isSelected ? 'linear-gradient(135deg, rgba(99, 102, 241, 0.35) 0%, rgba(168, 85, 247, 0.2) 100%)' : 'rgba(255, 255, 255, 0.03)',
                    border: isSelected ? '1px solid #6366f1' : '1px solid rgba(255, 255, 255, 0.08)',
                    color: isSelected ? '#ffffff' : '#9499b8',
                    fontSize: 12, fontWeight: isSelected ? 800 : 600, cursor: 'pointer',
                    textAlign: 'center', transition: 'all 0.15s ease'
                  }}
                  title={style.description}
                >
                  <div>{style.name}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Voice Identity Selector */}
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
            <option value="cinematic_jarvis">Cinematic JARVIS (Natural British Male - Flagship)</option>
            {availableVoices.map(v => (
              <option key={v.name} value={v.name}>
                {v.name} ({v.lang})
              </option>
            ))}
          </select>
        </div>

        {/* Prosody Dynamics Sliders: Expressiveness, Speed, Pitch, Volume */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          {/* Conversational Expressiveness */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, marginBottom: 6 }}>
              <span style={{ color: '#9499b8', textTransform: 'uppercase' }}>Expressiveness & Intonation</span>
              <span style={{ color: '#818cf8' }}>{Math.round(currentSettings.expressiveness * 100)}%</span>
            </div>
            <input
              type="range" min="0.5" max="1.5" step="0.05"
              value={currentSettings.expressiveness}
              onChange={(e) => handleUpdate({ expressiveness: parseFloat(e.target.value) })}
              style={{ width: '100%', accentColor: '#6366f1' }}
            />
          </div>

          {/* Speech Speed */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, marginBottom: 6 }}>
              <span style={{ color: '#9499b8', textTransform: 'uppercase' }}>Speech Speed</span>
              <span style={{ color: '#818cf8' }}>{currentSettings.speed.toFixed(2)}x</span>
            </div>
            <input
              type="range" min="0.8" max="1.4" step="0.02"
              value={currentSettings.speed}
              onChange={(e) => handleUpdate({ speed: parseFloat(e.target.value) })}
              style={{ width: '100%', accentColor: '#6366f1' }}
            />
          </div>

          {/* Voice Pitch */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, marginBottom: 6 }}>
              <span style={{ color: '#9499b8', textTransform: 'uppercase' }}>Voice Pitch</span>
              <span style={{ color: '#818cf8' }}>{currentSettings.pitch.toFixed(2)}</span>
            </div>
            <input
              type="range" min="0.75" max="1.25" step="0.02"
              value={currentSettings.pitch}
              onChange={(e) => handleUpdate({ pitch: parseFloat(e.target.value) })}
              style={{ width: '100%', accentColor: '#6366f1' }}
            />
          </div>

          {/* Speech Volume */}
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

        {/* Test Voice Sample Playback */}
        <div>
          <label style={{ fontSize: 11, fontWeight: 800, color: '#9499b8', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8, display: 'block' }}>
            TEST VOICE & EXPRESSIVE PROSODY
          </label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 160, overflowY: 'auto', paddingRight: 4 }}>
            {TEST_EXPRESSIVE_SAMPLES.map(sample => {
              const isPlaying = playingSampleId === sample.id;
              return (
                <div
                  key={sample.id}
                  style={{
                    padding: '8px 12px', background: 'rgba(255, 255, 255, 0.02)',
                    border: '1px solid rgba(255, 255, 255, 0.06)', borderRadius: 10,
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 11.5, fontWeight: 800, color: '#818cf8', marginBottom: 2 }}>
                      {sample.label}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#9499b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      "{sample.sample}"
                    </div>
                  </div>

                  <button
                    onClick={() => handlePlaySample(sample.id, sample.sample)}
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
