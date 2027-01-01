import { useState, useMemo, useEffect } from 'react';
import { useStore } from '../store/useStore';
import { format, subDays, addDays, differenceInMinutes, parse } from 'date-fns';
import { motion } from 'framer-motion';
import { Moon, Sun, Zap, Save, Plus, Activity, ChevronLeft, ChevronRight, Trash2, Check } from './common/icons';
import { AreaChart, Area, ResponsiveContainer, Tooltip } from 'recharts';
import { toast } from 'react-hot-toast';

function computeDurationInfo(startStr, endStr, fallbackMinutes = 0, fallbackHours = 0) {
  try {
    if (startStr && endStr && /^\d{2}:\d{2}$/.test(startStr) && /^\d{2}:\d{2}$/.test(endStr)) {
      const start = parse(startStr, 'HH:mm', new Date());
      let end = parse(endStr, 'HH:mm', new Date());
      if (end <= start) end = new Date(end.getTime() + 24 * 60 * 60 * 1000);
      const mins = differenceInMinutes(end, start);
      return { h: Math.floor(mins / 60), m: mins % 60, total: mins };
    }
  } catch {}
  const total = Number(fallbackMinutes) > 0
    ? Math.round(Number(fallbackMinutes))
    : Number(fallbackHours) > 0
      ? Math.round(Number(fallbackHours) * 60)
      : 0;
  return { h: Math.floor(total / 60), m: total % 60, total };
}

function formatDurationBadge(entry) {
  const info = computeDurationInfo(entry?.start, entry?.end, entry?.durationMinutes, entry?.hours);
  if (info.total <= 0) return '—';
  return `${info.h}h ${info.m}m`;
}

export default function BioHacker() {
  const {
    sleepLogs = {},
    sleepSession,
    energyLogs = {},
    logSleep,
    deleteSleepLog,
    startSleepSession,
    endSleepSession,
    logEnergy,
    isSleeping,
  } = useStore();

  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const [selectedDate, setSelectedDate] = useState(todayStr);

  const storedSleep = sleepLogs?.[selectedDate] || null;
  const currentEnergy = useMemo(() => {
    const raw = energyLogs?.[selectedDate];
    return Array.isArray(raw) ? raw : [];
  }, [energyLogs, selectedDate]);

  const [sleepData, setSleepData] = useState(() => ({
    start: storedSleep?.start || '22:30',
    end: storedSleep?.end || '06:30',
    quality: typeof storedSleep?.quality === 'number' ? storedSleep.quality : 7,
    notes: storedSleep?.notes || '',
  }));
  const [energyLevel, setEnergyLevel] = useState(7);

  // Sync local form whenever user switches dates or store/cloud updates
  useEffect(() => {
    if (storedSleep) {
      setSleepData({
        start: storedSleep.start || '22:30',
        end: storedSleep.end || '06:30',
        quality: typeof storedSleep.quality === 'number' ? storedSleep.quality : 7,
        notes: storedSleep.notes || '',
      });
    } else {
      setSleepData({ start: '22:30', end: '06:30', quality: 7, notes: '' });
    }
  }, [selectedDate, storedSleep]);

  const duration = useMemo(
    () => computeDurationInfo(sleepData.start, sleepData.end, storedSleep?.durationMinutes, storedSleep?.hours),
    [sleepData.start, sleepData.end, storedSleep?.durationMinutes, storedSleep?.hours]
  );

  // Day-wise recent sleep history (sorted newest first)
  const sleepHistory = useMemo(() => {
    return Object.entries(sleepLogs || {})
      .filter(([, val]) => val && typeof val === 'object')
      .map(([dateKey, val]) => {
        const dur = computeDurationInfo(val.start, val.end, val.durationMinutes, val.hours);
        const q = typeof val.quality === 'number' ? val.quality : null;
        return { dateKey, ...val, durationMinutes: dur.total, hours: Math.round((dur.total / 60) * 10) / 10, qualityNum: q };
      })
      .filter((e) => e.durationMinutes > 0 || e.qualityNum !== null)
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }, [sleepLogs]);

  const avgStats = useMemo(() => {
    const recent = sleepHistory.slice(0, 7);
    const withDur = recent.filter((e) => e.durationMinutes > 0);
    const withQ = recent.filter((e) => e.qualityNum !== null);
    const avgHrs = withDur.length ? (withDur.reduce((a, b) => a + b.durationMinutes, 0) / withDur.length / 60).toFixed(1) : '—';
    const avgQ = withQ.length ? (withQ.reduce((a, b) => a + b.qualityNum, 0) / withQ.length).toFixed(1) : '—';
    return { avgHrs, avgQ, count: recent.length };
  }, [sleepHistory]);

  const handleSaveSleep = () => {
    if (!sleepData.start || !sleepData.end) {
      toast.error('Please enter both bedtime and wake time');
      return;
    }
    logSleep(selectedDate, {
      start: sleepData.start,
      end: sleepData.end,
      quality: sleepData.quality,
      notes: sleepData.notes,
    });
    toast.success(`Sleep saved for ${format(new Date(`${selectedDate}T12:00:00`), 'MMM d')}`);
  };

  const handleSleepNow = () => {
    const now = new Date();
    startSleepSession(now.toISOString());
    const startTime = format(now, 'HH:mm');
    setSleepData((prev) => ({ ...prev, start: startTime }));
    toast.success(`Sleep started at ${startTime}. Tap "Wake Now" when you wake up.`);
  };

  const handleWakeNow = () => {
    endSleepSession({ quality: sleepData.quality, notes: sleepData.notes });
    setSelectedDate(todayStr);
    toast.success('Wake time & sleep duration saved automatically!');
  };

  const handleDeleteSleep = (dateKey) => {
    deleteSleepLog(dateKey);
    toast.success(`Removed sleep log for ${format(new Date(`${dateKey}T12:00:00`), 'MMM d')}`);
  };

  const handleShiftDate = (delta) => {
    const base = new Date(`${selectedDate}T12:00:00`);
    const next = delta < 0 ? subDays(base, 1) : addDays(base, 1);
    const nextStr = format(next, 'yyyy-MM-dd');
    if (nextStr > todayStr) return;
    setSelectedDate(nextStr);
  };

  const handleLogEnergy = () => {
    const time = format(new Date(), 'HH:mm');
    logEnergy(selectedDate, time, energyLevel);
    toast.success(`Energy pulse (${energyLevel}/10) logged for ${format(new Date(`${selectedDate}T12:00:00`), 'MMM d')}`);
  };

  const energyChartData = useMemo(() => {
    if (currentEnergy.length === 0) return [];
    return currentEnergy
      .filter((l) => l && typeof l.level === 'number')
      .map((l) => ({ ...l, label: l.time || '' }));
  }, [currentEnergy]);

  const dateLabel = selectedDate === todayStr
    ? `Today · ${format(new Date(`${selectedDate}T12:00:00`), 'MMM d')}`
    : format(new Date(`${selectedDate}T12:00:00`), 'EEE, MMM d');

  const isCrossMidnight = useMemo(() => {
    if (!sleepData.start || !sleepData.end) return false;
    return sleepData.start >= sleepData.end;
  }, [sleepData.start, sleepData.end]);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 20 }}>
      {/* Sleep Monitor Section */}
      <motion.div className="card" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        <div className="section-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ padding: 8, background: 'rgba(183, 201, 107, 0.12)', borderRadius: 12, color: 'var(--accent-primary)' }}>
              <Moon size={18} />
            </div>
            <div>
              <div className="section-title">Sleep Intelligence</div>
              <div style={{ fontSize: 10.5, color: storedSleep ? 'var(--color-success)' : 'var(--text-muted)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
                {storedSleep ? (
                  <><Check size={11} /> SAVED FOR {format(new Date(`${selectedDate}T12:00:00`), 'MMM d').toUpperCase()}</>
                ) : (
                  'NOT LOGGED FOR THIS DAY'
                )}
              </div>
            </div>
          </div>

          {/* Day Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'var(--bg-elevated)', padding: 3, borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
            <button type="button" className="btn btn-ghost btn-icon btn-xs" onClick={() => handleShiftDate(-1)} title="Previous day">
              <ChevronLeft size={14} />
            </button>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-primary)', padding: '0 6px', whiteSpace: 'nowrap' }}>{dateLabel}</span>
            <button type="button" className="btn btn-ghost btn-icon btn-xs" onClick={() => handleShiftDate(1)} disabled={selectedDate >= todayStr} title="Next day">
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        {/* Active Overnight Session Banner */}
        {isSleeping && sleepSession?.startedAt && (
          <div style={{
            marginTop: 12,
            padding: '10px 12px',
            borderRadius: 12,
            background: 'rgba(var(--accent-primary-rgb), 0.1)',
            border: '1px solid rgba(var(--accent-primary-rgb), 0.3)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            fontSize: 12
          }}>
            <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
              Sleeping since <strong>{sleepSession.startTime}</strong> ({sleepSession.startDate})
            </span>
            <button
              type="button"
              onClick={handleWakeNow}
              style={{ fontSize: 11, fontWeight: 800, background: 'var(--color-success)', color: 'var(--text-inverse)', border: 'none', borderRadius: 8, padding: '5px 10px', cursor: 'pointer' }}
            >
              Wake Now &amp; Save
            </button>
          </div>
        )}

        <div style={{ margin: '14px 0', padding: 16, background: 'var(--bg-elevated)', borderRadius: 16, textAlign: 'center' }}>
          <div style={{ fontSize: 36, fontWeight: 900, color: 'var(--text-primary)', letterSpacing: -1.5, fontVariantNumeric: 'tabular-nums' }}>
            {duration.h}<span style={{ fontSize: 16, color: 'var(--text-muted)', letterSpacing: 0, marginLeft: 3 }}>H</span> {duration.m}<span style={{ fontSize: 16, color: 'var(--text-muted)', letterSpacing: 0, marginLeft: 3 }}>M</span>
          </div>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--accent-primary)', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 2 }}>
            {isCrossMidnight ? 'Overnight Sleep (Previous Night → Morning)' : 'Daytime / Same-Day Sleep'}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <label className="form-label" style={{ fontSize: 10, margin: 0 }}>Bedtime</label>
              <button
                type="button"
                disabled={isSleeping}
                onClick={handleSleepNow}
                style={{ fontSize: 9, fontWeight: 900, background: isSleeping ? 'var(--bg-active)' : 'var(--accent-primary)', color: isSleeping ? 'var(--text-muted)' : 'var(--text-inverse)', border: 'none', borderRadius: 4, padding: '2px 6px', cursor: isSleeping ? 'default' : 'pointer', opacity: isSleeping ? 0.6 : 1 }}
              >
                {isSleeping ? 'ASLEEP' : 'SLEEP NOW'}
              </button>
            </div>
            <div style={{ position: 'relative' }}>
              <input type="time" className="form-input" value={sleepData.start} onChange={(e) => setSleepData({ ...sleepData, start: e.target.value })} />
            </div>
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <label className="form-label" style={{ fontSize: 10, margin: 0 }}>Wake Time</label>
              <button
                type="button"
                disabled={!isSleeping}
                onClick={handleWakeNow}
                style={{ fontSize: 9, fontWeight: 900, background: !isSleeping ? 'var(--bg-active)' : 'var(--color-success)', color: !isSleeping ? 'var(--text-muted)' : 'var(--text-inverse)', border: 'none', borderRadius: 4, padding: '2px 6px', cursor: !isSleeping ? 'default' : 'pointer', opacity: !isSleeping ? 0.6 : 1 }}
              >
                WAKE NOW
              </button>
            </div>
            <div style={{ position: 'relative' }}>
              <input type="time" className="form-input" value={sleepData.end} onChange={(e) => setSleepData({ ...sleepData, end: e.target.value })} />
            </div>
          </div>
        </div>

        <div className="form-group" style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label className="form-label" style={{ fontSize: 10 }}>Recovery Quality</label>
            <span style={{ fontSize: 12, fontWeight: 900, color: 'var(--accent-primary)' }}>{sleepData.quality}/10</span>
          </div>
          <input
            type="range" min="1" max="10" step="1"
            style={{ width: '100%', height: 6, borderRadius: 3, accentColor: 'var(--accent-primary)', cursor: 'pointer' }}
            value={sleepData.quality}
            onChange={(e) => setSleepData({ ...sleepData, quality: parseInt(e.target.value, 10) })}
          />
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
          <input
            type="text"
            className="form-input"
            placeholder="Optional note (e.g. woke once, deep sleep)..."
            value={sleepData.notes}
            onChange={(e) => setSleepData({ ...sleepData, notes: e.target.value })}
            style={{ fontSize: 12, flex: 1, minWidth: 0 }}
          />
          <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveSleep} style={{ flexShrink: 0, gap: 6 }}>
            <Save size={14} /> Save
          </button>
        </div>

        {/* Day-Wise Sleep History Log */}
        <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, fontSize: 10.5 }}>
            <span style={{ fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.7 }}>
              Recent Sleep Log ({sleepHistory.length})
            </span>
            <span style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>
              7d avg: {avgStats.avgHrs}h · {avgStats.avgQ}/10
            </span>
          </div>

          {sleepHistory.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '10px 12px', borderRadius: 10, border: '1px dashed var(--border-subtle)', textAlign: 'center' }}>
              No nights saved yet. Pick times and click Save or use Sleep Now / Wake Now.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 168, overflowY: 'auto' }}>
              {sleepHistory.slice(0, 14).map((entry) => {
                const isSelected = entry.dateKey === selectedDate;
                return (
                  <div
                    key={entry.dateKey}
                    onClick={() => setSelectedDate(entry.dateKey)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '8px 10px',
                      borderRadius: 10,
                      cursor: 'pointer',
                      background: isSelected ? 'rgba(var(--accent-primary-rgb), 0.12)' : 'var(--bg-elevated)',
                      border: isSelected ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                      fontSize: 12,
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                        {format(new Date(`${entry.dateKey}T12:00:00`), 'EEE, MMM d')}
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {entry.start && entry.end ? `${entry.start} → ${entry.end}` : 'Manual hours'}{entry.notes ? ` · ${entry.notes}` : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                      <span style={{ fontWeight: 800, color: 'var(--accent-primary)', fontVariantNumeric: 'tabular-nums' }}>
                        {formatDurationBadge(entry)}
                      </span>
                      <span style={{ fontSize: 10.5, fontWeight: 700, color: entry.qualityNum >= 7 ? 'var(--color-success)' : 'var(--color-warning)' }}>
                        {entry.qualityNum !== null ? `${entry.qualityNum}/10` : '—'}
                      </span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon btn-xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteSleep(entry.dateKey);
                        }}
                        title="Delete sleep entry"
                        style={{ padding: 2, color: 'var(--text-muted)' }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </motion.div>

      {/* Energy Pulse Section */}
      <motion.div className="card" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.1 }}>
        <div className="section-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ padding: 8, background: 'rgba(114, 169, 154, 0.14)', borderRadius: 12, color: 'var(--color-success)' }}>
              <Zap size={18} />
            </div>
            <div>
              <div className="section-title">Energy Pulse</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>BIOMETRIC FLOW · {dateLabel.toUpperCase()}</div>
            </div>
          </div>
          <button className="btn btn-primary btn-sm" onClick={handleLogEnergy} style={{ padding: '4px 12px' }}>
            Log <Plus size={14} />
          </button>
        </div>

        <div style={{ height: 120, minHeight: 120, margin: '15px 0', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {energyChartData.length === 0 ? (
            <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, border: '1px dashed var(--border-subtle)', borderRadius: 'var(--radius-md)', color: 'var(--text-muted)', fontSize: 12 }}>
              <Activity size={20} style={{ opacity: 0.5 }} />
              <span>No energy pulses logged for this day</span>
            </div>
          ) : (
            <ResponsiveContainer width="99%" height="100%" debounce={80}>
              <AreaChart data={energyChartData}>
                <defs>
                  <linearGradient id="energyGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--color-success)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="var(--color-success)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <Tooltip
                  contentStyle={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-default)', borderRadius: 8, fontSize: 11, color: 'var(--text-primary)' }}
                  labelFormatter={(v) => `Time: ${v}`}
                />
                <Area type="monotone" dataKey="level" name="Energy" stroke="var(--color-success)" strokeWidth={2.5} fill="url(#energyGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        <div style={{ background: 'var(--bg-elevated)', padding: 16, borderRadius: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Pulse Intensity</span>
            <span style={{ fontSize: 18, fontWeight: 900, color: 'var(--color-success)', fontVariantNumeric: 'tabular-nums' }}>{energyLevel}</span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {[1,2,3,4,5,6,7,8,9,10].map(val => (
              <button
                key={val}
                type="button"
                aria-label={`Set energy level ${val}`}
                onClick={() => setEnergyLevel(val)}
                style={{
                  flex: 1, height: 30, borderRadius: 6, border: 'none',
                  background: energyLevel === val ? 'var(--color-success)' : 'var(--bg-active)',
                  color: energyLevel === val ? 'var(--text-inverse)' : 'var(--text-muted)',
                  fontSize: 10, fontWeight: 900, cursor: 'pointer',
                  transition: 'transform 0.15s, opacity 0.15s, background-color 0.15s, border-color 0.15s, color 0.15s'
                }}
              >
                {val}
              </button>
            ))}
          </div>
        </div>

        <div style={{ marginTop: 16, display: 'flex', gap: 10 }}>
          <div style={{ flex: 1, padding: 12, background: 'rgba(var(--accent-primary-rgb), 0.05)', borderRadius: 12, border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: 9, fontWeight: 900, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Peak State</div>
            <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--text-primary)', marginTop: 2 }}>
              {energyChartData.length > 0 ? energyChartData.reduce((prev, current) => (prev.level > current.level) ? prev : current).time : 'No Data'}
            </div>
          </div>
          <div style={{ flex: 1, padding: 12, background: 'rgba(var(--accent-primary-rgb), 0.05)', borderRadius: 12, border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: 9, fontWeight: 900, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Tactical Projection</div>
            <div style={{ fontSize: 13, fontWeight: 800, color: sleepData.quality >= 7 ? 'var(--color-success)' : 'var(--color-warning)', marginTop: 2 }}>
              {sleepData.quality >= 8 ? '+15% Efficiency' : sleepData.quality >= 6 ? 'Standard Flow' : '-20% Friction'}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
