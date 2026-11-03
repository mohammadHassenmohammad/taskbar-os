import React, { useState } from 'react';
import { useStore } from '../../../store/useStore.js';
import { 
  Volume2, VolumeX, Mic, Play, RefreshCw, X, Shield, 
  Sparkles, Sliders, CheckCircle2 
} from 'lucide-react';
import { KOKORO_VOICES, kokoroTTS } from '../tts/kokoroProvider.js';
import { voiceManager } from '../voiceStateManager.js';
import toast from 'react-hot-toast';

export default function VoiceSettingsPanel({ isOpen, onClose }) {
  const { voiceSettings = {}, setVoiceSettings } = useStore();
  const [previewingVoice, setPreviewingVoice] = useState(null);

  if (!isOpen) return null;

  const currentSettings = {
    voiceOutputEnabled: voiceSettings.voiceOutputEnabled ?? true,
    talkbackEnabled: voiceSettings.talkbackEnabled ?? false,
    selectedVoice: voiceSettings.selectedVoice || 'bm_george',
    language: voiceSettings.language || 'en-US',
    speed: voiceSettings.speed ?? 1.0,
    volume: voiceSettings.volume ?? 1.0,
    autoEmotionEnabled: voiceSettings.autoEmotionEnabled ?? true,
    emotionIntensity: voiceSettings.emotionIntensity ?? 1.0,
    autoInterruption: voiceSettings.autoInterruption ?? true,
    silenceThresholdMs: voiceSettings.silenceThresholdMs ?? 1800,
    ttsProvider: voiceSettings.ttsProvider || 'kokoro'
  };

  const handleUpdate = (updates) => {
    setVoiceSettings(updates);
    if (updates.talkbackEnabled !== undefined) {
      voiceManager.toggleTalkback(updates.talkbackEnabled);
    }
    if (updates.voiceOutputEnabled !== undefined) {
      voiceManager.voiceOutputEnabled = updates.voiceOutputEnabled;
    }
  };

  const handlePreviewVoice = async (voiceId) => {
    setPreviewingVoice(voiceId);
    try {
      await kokoroTTS.previewVoice(voiceId);
    } catch {
      toast.error('Voice preview failed');
    } finally {
      setPreviewingVoice(null);
    }
  };

  const handleResetDefaults = () => {
    const defaults = {
      voiceOutputEnabled: true,
      talkbackEnabled: false,
      selectedVoice: 'bm_george',
      language: 'en-US',
      speed: 1.0,
      volume: 1.0,
      pitch: 1.0,
      autoEmotionEnabled: true,
      emotionIntensity: 1.0,
      autoInterruption: true,
      silenceThresholdMs: 1800,
      ttsProvider: 'kokoro'
    };
    setVoiceSettings(defaults);
    voiceManager.toggleTalkback(false);
    toast.success('Voice settings restored to tactical defaults');
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0, 0, 0, 0.75)',
      backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 999999, padding: 16
    }}>
      <div className="card" style={{
        maxWidth: 580, width: '100%', maxHeight: '90vh', overflowY: 'auto',
        background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: 20, padding: 24,
        display: 'flex', flexDirection: 'column', gap: 20
      }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(99,102,241,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Volume2 size={20} color="var(--accent-primary)" />
            </div>
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 900, color: 'var(--text-primary)', margin: 0 }}>
                JARVIS Voice & Speech Engine
              </h2>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Kokoro TTS, 16-emotion adaptive delivery & Talkback loop
              </div>
            </div>
          </div>

          <button className="btn btn-ghost btn-icon btn-sm" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* Toggles Row */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {/* Spoken Audio Toggle */}
          <div
            onClick={() => handleUpdate({ voiceOutputEnabled: !currentSettings.voiceOutputEnabled })}
            style={{
              padding: '12px 14px', background: 'var(--bg-elevated)', borderRadius: 12,
              border: currentSettings.voiceOutputEnabled ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
              cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
            }}
          >
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>Voice Output</div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Speak JARVIS replies</div>
            </div>
            <span style={{
              fontSize: 10, fontWeight: 800, padding: '2px 8px', borderRadius: 999,
              background: currentSettings.voiceOutputEnabled ? 'var(--accent-primary)' : 'var(--bg-card)',
              color: currentSettings.voiceOutputEnabled ? 'white' : 'var(--text-muted)'
            }}>
              {currentSettings.voiceOutputEnabled ? 'ON' : 'OFF'}
            </span>
          </div>

          {/* Talkback Loop Toggle */}
          <div
            onClick={() => handleUpdate({ talkbackEnabled: !currentSettings.talkbackEnabled })}
            style={{
              padding: '12px 14px', background: 'var(--bg-elevated)', borderRadius: 12,
              border: currentSettings.talkbackEnabled ? '1px solid #10b981' : '1px solid var(--border-subtle)',
              cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
            }}
          >
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>Talkback Loop</div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Auto-listen after speaking</div>
            </div>
            <span style={{
              fontSize: 10, fontWeight: 800, padding: '2px 8px', borderRadius: 999,
              background: currentSettings.talkbackEnabled ? '#10b981' : 'var(--bg-card)',
              color: currentSettings.talkbackEnabled ? 'white' : 'var(--text-muted)'
            }}>
              {currentSettings.talkbackEnabled ? 'ACTIVE' : 'OFF'}
            </span>
          </div>
        </div>

        {/* Kokoro Voice Selection */}
        <div>
          <label style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8, display: 'block' }}>
            Kokoro TTS Neural Voice ({KOKORO_VOICES.length} Voices Available)
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 8, maxHeight: 180, overflowY: 'auto', paddingRight: 4 }}>
            {KOKORO_VOICES.map(voice => (
              <div
                key={voice.id}
                onClick={() => handleUpdate({ selectedVoice: voice.id })}
                style={{
                  padding: '8px 12px', background: 'var(--bg-elevated)', borderRadius: 10,
                  border: currentSettings.selectedVoice === voice.id ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                  cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}
              >
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)' }}>{voice.name}</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{voice.accent} · {voice.style}</div>
                </div>

                <button
                  type="button"
                  className="btn btn-ghost btn-icon btn-sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePreviewVoice(voice.id);
                  }}
                  title="Preview Voice"
                  style={{ color: 'var(--accent-primary)', flexShrink: 0 }}
                >
                  <Play size={12} fill="currentColor" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Sliders: Speed & Volume */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, marginBottom: 6 }}>
              <span style={{ color: 'var(--text-muted)', textTransform: 'uppercase' }}>Speech Speed</span>
              <span style={{ color: 'var(--accent-primary)' }}>{currentSettings.speed.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min="0.75"
              max="1.50"
              step="0.05"
              value={currentSettings.speed}
              onChange={(e) => handleUpdate({ speed: parseFloat(e.target.value) })}
              style={{ width: '100%', accentColor: 'var(--accent-primary)' }}
            />
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, marginBottom: 6 }}>
              <span style={{ color: 'var(--text-muted)', textTransform: 'uppercase' }}>Speech Volume</span>
              <span style={{ color: 'var(--accent-primary)' }}>{Math.round(currentSettings.volume * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.1"
              max="1.0"
              step="0.05"
              value={currentSettings.volume}
              onChange={(e) => handleUpdate({ volume: parseFloat(e.target.value) })}
              style={{ width: '100%', accentColor: 'var(--accent-primary)' }}
            />
          </div>
        </div>

        {/* Emotion Adaptive Delivery */}
        <div style={{ padding: 14, background: 'var(--bg-elevated)', borderRadius: 12, border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={16} color="var(--accent-primary)" />
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>Adaptive Emotion Delivery</span>
            </div>
            <button
              className={`btn btn-xs ${currentSettings.autoEmotionEnabled ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => handleUpdate({ autoEmotionEnabled: !currentSettings.autoEmotionEnabled })}
            >
              {currentSettings.autoEmotionEnabled ? 'Enabled' : 'Disabled'}
            </button>
          </div>
          <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: 0, lineHeight: 1.5 }}>
            Automatically selects between 16 vocal styles (Empathetic, Excited, Confident, Calm, Playful, etc.) based on real conversational context.
          </p>
        </div>

        {/* Actions Footer */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
          <button
            className="btn btn-ghost btn-sm"
            onClick={handleResetDefaults}
            style={{ fontSize: 11, color: 'var(--text-muted)' }}
          >
            Reset Defaults
          </button>

          <button
            className="btn btn-primary btn-sm"
            onClick={onClose}
            style={{ fontWeight: 700 }}
          >
            Save & Close
          </button>
        </div>
      </div>
    </div>
  );
}
