import React, { useState, useEffect } from 'react';
import { useStore } from '../store/useStore';
import { calendarClientService } from '../services/calendarService';
import { 
  Calendar as CalendarIcon, ShieldCheck, Key, RefreshCw, CheckCircle2, 
  AlertTriangle, XCircle, ExternalLink, Zap, Terminal, Activity, 
  Lock, Check, Settings, Eye, Sliders, Database, ArrowRight
} from 'lucide-react';
import toast from 'react-hot-toast';

export default function Integrations() {
  const { 
    calendarEvents, calendarSyncStatus, setCalendarEvents, setCalendarSyncStatus,
    integrationPermissions, updateIntegrationPermissions, toolExecutionHistory
  } = useStore();

  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [calendarStatus, setCalendarStatus] = useState(calendarSyncStatus || {});
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [showConfig, setShowConfig] = useState(false);
  const [activeTab, setActiveTab] = useState('integrations'); // 'integrations' | 'tools' | 'audit'

  // Fetch live calendar status on mount
  useEffect(() => {
    loadCalendarStatus();
  }, []);

  // Check URL query parameters for OAuth callback
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const code = urlParams.get('code');
    if (code) {
      handleOAuthCode(code);
    }
  }, []);

  const loadCalendarStatus = async () => {
    try {
      const status = await calendarClientService.getStatus();
      setCalendarStatus(status);
      setCalendarSyncStatus(status);

      const cfg = await calendarClientService.getConfig();
      if (cfg?.google?.clientId) setClientId(cfg.google.clientId);
    } catch (e) {
      console.warn('Failed to fetch calendar status:', e);
    }
  };

  const handleOAuthCode = async (code) => {
    setLoading(true);
    try {
      const redirectUri = `${window.location.origin}/integrations`;
      const res = await calendarClientService.handleOAuthCallback(code, redirectUri);
      toast.success(`Google Calendar successfully connected as ${res.email || 'Primary Account'}!`, { icon: '🎉' });
      // Clear code from URL without reload
      window.history.replaceState({}, document.title, window.location.pathname);
      await loadCalendarStatus();
      await handleSync();
    } catch (err) {
      toast.error(`OAuth connection failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveConfig = async () => {
    if (!clientId.trim()) {
      toast.error('Google Client ID is required');
      return;
    }
    setLoading(true);
    try {
      await calendarClientService.saveConfig({
        clientId: clientId.trim(),
        clientSecret: clientSecret.trim()
      });
      toast.success('Configuration saved on secure backend');
      setShowConfig(false);
      await loadCalendarStatus();
    } catch (err) {
      toast.error(err.message || 'Failed to save configuration');
    } finally {
      setLoading(false);
    }
  };

  const handleConnectCalendar = async () => {
    setLoading(true);
    try {
      const redirectUri = `${window.location.origin}/integrations`;
      const authUrl = await calendarClientService.getAuthUrl(redirectUri);
      window.location.href = authUrl;
    } catch (err) {
      toast.error(err.message || 'Could not initiate OAuth authorization');
      setShowConfig(true);
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = async () => {
    if (!window.confirm('Are you sure you want to disconnect Google Calendar? This will clear local calendar tokens.')) {
      return;
    }
    setLoading(true);
    try {
      await calendarClientService.disconnect();
      setCalendarEvents([]);
      const newStatus = { isConnected: false, email: null, lastSync: null, error: null };
      setCalendarStatus(newStatus);
      setCalendarSyncStatus(newStatus);
      toast.success('Google Calendar disconnected');
    } catch (err) {
      toast.error(`Disconnect failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await calendarClientService.syncCalendar();
      if (res.events) {
        setCalendarEvents(res.events);
      }
      setCalendarStatus(prev => ({
        ...prev,
        lastSync: res.lastSync || new Date().toISOString(),
        cachedEventsCount: res.count || 0
      }));
      setCalendarSyncStatus({
        isConnected: true,
        lastSync: res.lastSync || new Date().toISOString(),
        cachedCount: res.count || 0
      });
      toast.success(`Synchronized ${res.count || 0} events from Google Calendar`, { icon: '🔄' });
    } catch (err) {
      toast.error(err.message || 'Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  const togglePermission = (key) => {
    const updated = {
      ...integrationPermissions,
      [key]: !integrationPermissions[key]
    };
    updateIntegrationPermissions(updated);
    toast.success(`Updated permission: ${key}`);
  };

  // Tools List for Catalog
  const availableTools = [
    { id: 'get_historical_activity', name: 'Historical Activity Intelligence', desc: 'Investigates any past date or range (e.g. "second half of October"), cross-referencing tasks, workouts, habits, and calendar.', category: 'Intelligence', risk: 'Low' },
    { id: 'get_calendar_events', name: 'Google Calendar Event Reader', desc: 'Queries scheduled events with date range and local timezone resolution.', category: 'Calendar', risk: 'Low' },
    { id: 'create_calendar_event', name: 'Google Calendar Event Creator', desc: 'Schedules new events with ISO start/end and summaries.', category: 'Calendar', risk: 'Low' },
    { id: 'delete_calendar_event', name: 'Google Calendar Event Remover', desc: 'Deletes scheduled events from external calendar (Requires authorization).', category: 'Calendar', risk: 'Consequential' },
    { id: 'compare_scheduled_vs_actual', name: 'Cross-Module Schedule vs Actual', desc: 'Compares planned calendar blocks against verified completed missions and workouts.', category: 'Analytics', risk: 'Low' },
    { id: 'get_verified_nutrition', name: 'Authoritative Nutrition Verification', desc: 'Calculates verified macros directly from stored food records, forbidding estimation.', category: 'Nutrition', risk: 'Low' },
    { id: 'create_task', name: 'Task Mission Creator', desc: 'Creates new task entries with priority, category, and date.', category: 'Tasks', risk: 'Low' },
    { id: 'delete_task', name: 'Task Deletion & XP Reversal', desc: 'Deletes tasks and cleanly reverses awarded XP from progression ledger.', category: 'Tasks', risk: 'Consequential' },
    { id: 'log_water', name: 'Hydration Intake Logger', desc: 'Logs water glasses towards daily biological recovery goal.', category: 'Wellness', risk: 'Low' },
    { id: 'start_focus', name: 'Pomodoro Focus Block Starter', desc: 'Initiates deep work timer sessions linked to tactical missions.', category: 'Focus', risk: 'Low' }
  ];

  return (
    <div className="container" style={{ maxWidth: 1080, margin: '0 auto', padding: '24px 16px', display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ background: 'var(--accent-glow, rgba(99, 102, 241, 0.15))', padding: 8, borderRadius: 10, color: 'var(--accent-primary, #6366f1)' }}>
              <ShieldCheck size={24} />
            </div>
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>
              JARVIS Integrations & Permissions Hub
            </h1>
          </div>
          <p style={{ margin: '6px 0 0 0', color: 'var(--text-secondary)', fontSize: 14 }}>
            Manage external service connections, autonomous tool authorizations, and security audit trails.
          </p>
        </div>

        {/* Tab switchers */}
        <div style={{ display: 'flex', background: 'var(--bg-elevated)', padding: 4, borderRadius: 12, border: '1px solid var(--border-subtle)' }}>
          <button
            className={`btn btn-sm ${activeTab === 'integrations' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setActiveTab('integrations')}
            style={{ borderRadius: 8, fontSize: 13, fontWeight: 700 }}
          >
            Connected Services
          </button>
          <button
            className={`btn btn-sm ${activeTab === 'tools' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setActiveTab('tools')}
            style={{ borderRadius: 8, fontSize: 13, fontWeight: 700 }}
          >
            Tool Catalog
          </button>
          <button
            className={`btn btn-sm ${activeTab === 'audit' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setActiveTab('audit')}
            style={{ borderRadius: 8, fontSize: 13, fontWeight: 700 }}
          >
            Execution Audit Log
          </button>
        </div>
      </div>

      {activeTab === 'integrations' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Google Calendar Card */}
          <div className="card" style={{ padding: 24, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 16 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div style={{ width: 48, height: 48, borderRadius: 12, background: 'rgba(66, 133, 244, 0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#4285F4' }}>
                  <CalendarIcon size={26} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Google Calendar</h2>
                    {calendarStatus.isConnected ? (
                      <span className="badge badge-success" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, padding: '3px 8px' }}>
                        <CheckCircle2 size={12} /> Connected
                      </span>
                    ) : (
                      <span className="badge badge-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, padding: '3px 8px' }}>
                        <XCircle size={12} /> Disconnected
                      </span>
                    )}
                  </div>
                  <p style={{ margin: '4px 0 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
                    Official Google Calendar v3 API integration for schedule retrieval, event creation, and historical cross-referencing.
                  </p>
                </div>
              </div>

              {/* Action buttons */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {calendarStatus.isConnected ? (
                  <>
                    <button 
                      className="btn btn-secondary btn-sm" 
                      onClick={handleSync}
                      disabled={syncing}
                      style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                    >
                      <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
                      {syncing ? 'Syncing...' : 'Sync Now'}
                    </button>
                    <button 
                      className="btn btn-danger btn-sm" 
                      onClick={handleDisconnect}
                      disabled={loading}
                    >
                      Disconnect
                    </button>
                  </>
                ) : (
                  <>
                    <button 
                      className="btn btn-ghost btn-sm" 
                      onClick={() => setShowConfig(!showConfig)}
                      style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                    >
                      <Settings size={14} />
                      {showConfig ? 'Hide Config' : 'Configure API Keys'}
                    </button>
                    <button 
                      className="btn btn-primary btn-sm" 
                      onClick={handleConnectCalendar}
                      disabled={loading}
                      style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                    >
                      <ExternalLink size={14} />
                      Connect Google Calendar
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Connection Details if Connected */}
            {calendarStatus.isConnected && (
              <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border-subtle)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-elevated)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Account</div>
                  <div style={{ fontSize: 14, fontWeight: 700, marginTop: 4, color: 'var(--text-primary)' }}>{calendarStatus.email || 'Primary Account'}</div>
                </div>
                <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-elevated)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Synchronized Events</div>
                  <div style={{ fontSize: 14, fontWeight: 700, marginTop: 4, color: 'var(--accent-primary)' }}>{calendarEvents.length || calendarStatus.cachedEventsCount || 0} Events in Cache</div>
                </div>
                <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-elevated)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Last Successful Sync</div>
                  <div style={{ fontSize: 14, fontWeight: 700, marginTop: 4, color: 'var(--text-primary)' }}>
                    {calendarStatus.lastSync ? new Date(calendarStatus.lastSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'Never'}
                  </div>
                </div>
                <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-elevated)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Timezone</div>
                  <div style={{ fontSize: 14, fontWeight: 700, marginTop: 4, color: 'var(--text-primary)' }}>{calendarStatus.defaultTimezone || 'Asia/Kolkata'}</div>
                </div>
              </div>
            )}

            {/* Optional OAuth Configuration Drawer */}
            {showConfig && !calendarStatus.isConnected && (
              <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-elevated)', padding: 16, borderRadius: 12 }}>
                <h3 style={{ margin: '0 0 8px 0', fontSize: 14, fontWeight: 800 }}>Google OAuth Credentials</h3>
                <p style={{ margin: '0 0 16px 0', fontSize: 12, color: 'var(--text-secondary)' }}>
                  Credentials are saved securely on the backend server (`server/data/calendar_config.json`) and are never sent to frontend code.
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Google Client ID</label>
                    <input 
                      type="text" 
                      className="input input-sm" 
                      placeholder="e.g. 123456789-abcdefg.apps.googleusercontent.com"
                      value={clientId}
                      onChange={(e) => setClientId(e.target.value)}
                      style={{ width: '100%', fontFamily: 'monospace' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Google Client Secret</label>
                    <input 
                      type="password" 
                      className="input input-sm" 
                      placeholder="e.g. GOCSPX-xxxxxxxxxxxxxxxx"
                      value={clientSecret}
                      onChange={(e) => setClientSecret(e.target.value)}
                      style={{ width: '100%', fontFamily: 'monospace' }}
                    />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => setShowConfig(false)}>Cancel</button>
                    <button className="btn btn-primary btn-sm" onClick={handleSaveConfig} disabled={loading}>
                      Save Credentials
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Permissions Matrix */}
          <div className="card" style={{ padding: 24, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 16 }}>
            <h2 style={{ margin: '0 0 6px 0', fontSize: 18, fontWeight: 800 }}>JARVIS Application Permissions</h2>
            <p style={{ margin: '0 0 20px 0', fontSize: 13, color: 'var(--text-secondary)' }}>
              Configure what data JARVIS is permitted to read and which operations it can execute.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', background: 'var(--bg-elevated)', borderRadius: 10 }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>TaskBar OS Complete Module Read</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Allows JARVIS to read tasks, habits, workouts, nutrition, wellness, and focus metrics for reports.</div>
                </div>
                <input 
                  type="checkbox" 
                  checked={integrationPermissions?.fullAppRead !== false}
                  onChange={() => togglePermission('fullAppRead')}
                  style={{ width: 18, height: 18, cursor: 'pointer', accentColor: 'var(--accent-primary)' }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', background: 'var(--bg-elevated)', borderRadius: 10 }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>Google Calendar Access</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Grants permission to read and manage scheduled events via Google Calendar v3.</div>
                </div>
                <input 
                  type="checkbox" 
                  checked={integrationPermissions?.googleCalendar !== false}
                  onChange={() => togglePermission('googleCalendar')}
                  style={{ width: 18, height: 18, cursor: 'pointer', accentColor: 'var(--accent-primary)' }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', background: 'var(--bg-elevated)', borderRadius: 10 }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>Autonomous Actions & Proposals</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Enables interactive 1-click execution chips with consequential safety confirmation.</div>
                </div>
                <input 
                  type="checkbox" 
                  checked={integrationPermissions?.autonomousActions !== false}
                  onChange={() => togglePermission('autonomousActions')}
                  style={{ width: 18, height: 18, cursor: 'pointer', accentColor: 'var(--accent-primary)' }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'tools' && (
        <div className="card" style={{ padding: 24, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 16 }}>
          <h2 style={{ margin: '0 0 6px 0', fontSize: 18, fontWeight: 800 }}>JARVIS Operational Tool Registry</h2>
          <p style={{ margin: '0 0 20px 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            Every tool connects directly to verified application services and databases. No simulated responses.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {availableTools.map(tool => (
              <div key={tool.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px', background: 'var(--bg-elevated)', borderRadius: 12, border: '1px solid var(--border-subtle)' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-primary)' }}>{tool.name}</span>
                    <span className="badge badge-secondary" style={{ fontSize: 10, padding: '2px 6px' }}>{tool.category}</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>{tool.desc}</div>
                </div>
                <div>
                  <span className={`badge ${tool.risk === 'Consequential' ? 'badge-danger' : 'badge-primary'}`} style={{ fontSize: 11, padding: '4px 8px' }}>
                    {tool.risk} Risk
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="card" style={{ padding: 24, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Tool Execution Audit Trail</h2>
              <p style={{ margin: '4px 0 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
                Immutable log of operations executed by JARVIS with timestamps and results.
              </p>
            </div>
            <span className="badge badge-secondary" style={{ fontSize: 12 }}>
              {(toolExecutionHistory || []).length} Records
            </span>
          </div>

          {(toolExecutionHistory || []).length === 0 ? (
            <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)', background: 'var(--bg-elevated)', borderRadius: 12 }}>
              <Terminal size={32} style={{ margin: '0 auto 8px auto', opacity: 0.5 }} />
              <div>No tool executions recorded yet in this session.</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(toolExecutionHistory || []).map(entry => (
                <div key={entry.id} style={{ padding: '12px 16px', background: 'var(--bg-elevated)', borderRadius: 10, border: '1px solid var(--border-subtle)', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ fontWeight: 800, color: 'var(--accent-primary)' }}>{entry.tool}</div>
                    <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>{JSON.stringify(entry.payload || entry.result || {})}</div>
                  </div>
                  <div style={{ textAlign: 'right', color: 'var(--text-muted)' }}>
                    <div>{new Date(entry.timestamp).toLocaleTimeString()}</div>
                    <span className={`badge ${entry.status === 'success' ? 'badge-success' : 'badge-danger'}`} style={{ fontSize: 10, padding: '2px 6px', marginTop: 4 }}>
                      {entry.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

