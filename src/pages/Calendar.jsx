import { useState, useEffect } from 'react';
import { useStore } from '../store/useStore';
import { 
  format, startOfMonth, endOfMonth, eachDayOfInterval, isToday, getDay,
  startOfWeek, endOfWeek, subWeeks, addWeeks
} from 'date-fns';
import { Icon } from '../components/common/Icon';
import { ChevronLeft, ChevronRight, Plus, Sparkles, Trash2, LayoutGrid, Columns, Target } from '../components/common/icons';
import { motion, AnimatePresence } from 'framer-motion';
import TaskCard from '../components/TaskCard';
import TaskModal from '../components/TaskModal';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function Calendar() {
  const { 
    tasks, submittedDays, activeDate, setActiveDate, setPage, 
    waterCompletions, applyRoutinesToDate, quickNotes, deleteQuickNote, 
    dietEntries, setDietActiveDate, habits = [], habitLogs = {}, workouts = {}, projects = [], studySessions = [],
    calendarEvents = [], calendarSyncStatus = {}
  } = useStore();
  const [calendarView, setCalendarView] = useState('month'); // 'month' | 'week'
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [currentWeek, setCurrentWeek] = useState(new Date());
  const [showModal, setShowModal] = useState(false);
  const [selectedDate, setSelectedDate] = useState(activeDate);
  const [editTask, setEditTask] = useState(null);

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const startPad = getDay(monthStart); // 0=Sun

  // Weekly Planner intervals
  const weekStart = startOfWeek(currentWeek, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(currentWeek, { weekStartsOn: 1 });
  const weekDays = eachDayOfInterval({ start: weekStart, end: weekEnd });

  // TEMPORAL MISSION FORESIGHT: Apply routines to all days in the current view
  useEffect(() => {
    const list = calendarView === 'month' ? days : weekDays;
    list.forEach(day => {
      const key = format(day, 'yyyy-MM-dd');
      applyRoutinesToDate(key);
    });
  }, [currentMonth, currentWeek, calendarView, applyRoutinesToDate]);

  const prevMonth = () => setCurrentMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1));
  const nextMonth = () => setCurrentMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1));

  const selectedTasks = tasks[selectedDate] || [];
  const sel = new Date(selectedDate + 'T00:00:00');
  const isSelectedToday = isToday(sel);

  const formatTimeShort = (seconds) => {
    if (!seconds) return '0s';
    const m = Math.floor(seconds / 60);
    if (m >= 60) return `${Math.floor(m/60)}h ${m%60}m`;
    return `${m}m`;
  };

  return (
    <div className="calendar-layout">
      {/* Calendar panel */}
      <div className="calendar-main-col">
        {/* View Switcher Bar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, flexShrink: 0 }}>
          <div style={{ display: 'flex', background: 'var(--bg-elevated)', padding: 3, borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
            <button
              className={`btn btn-sm ${calendarView === 'month' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setCalendarView('month')}
              style={{ padding: '5px 12px', fontSize: 12, fontWeight: 700, borderRadius: 7 }}
            >
              <LayoutGrid size={13} style={{ marginRight: 6 }} />
              Month Matrix
            </button>
            <button
              className={`btn btn-sm ${calendarView === 'week' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setCalendarView('week')}
              style={{ padding: '5px 12px', fontSize: 12, fontWeight: 700, borderRadius: 7 }}
            >
              <Columns size={13} style={{ marginRight: 6 }} />
              Unified Weekly Planner
            </button>
          </div>

          {calendarView === 'week' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setCurrentWeek(w => subWeeks(w, 1))}><ChevronLeft size={16} /></button>
              <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--text-primary)' }}>
                {format(weekStart, 'MMM d')} – {format(weekEnd, 'MMM d, yyyy')}
              </span>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setCurrentWeek(w => addWeeks(w, 1))}><ChevronRight size={16} /></button>
              <button 
                className="btn btn-secondary btn-xs" 
                onClick={() => setCurrentWeek(new Date())}
                style={{ fontSize: 11, fontWeight: 700, borderRadius: 8 }}
              >
                Today's Week
              </button>
            </div>
          )}
        </div>

        {calendarView === 'month' ? (
          /* Month nav & matrix */
          <motion.div
            className="card calendar-month-card"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexShrink: 0 }}>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={prevMonth}><ChevronLeft size={18} /></button>
              <h2 style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)', letterSpacing: -0.4, margin: 0 }}>
                {format(currentMonth, 'MMMM yyyy')}
              </h2>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={nextMonth}><ChevronRight size={18} /></button>
            </div>

            {/* Weekday headers */}
            <div className="calendar-grid" style={{ marginBottom: 6, flexShrink: 0 }}>
              {WEEKDAYS.map((d) => (
                <div key={d} style={{ textAlign: 'center', fontSize: 10.5, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 1 }}>
                  {d}
                </div>
              ))}
            </div>

            {/* Days grid */}
            <div className="calendar-grid calendar-days-grid">
              {Array.from({ length: startPad }).map((_, i) => (
                <div key={`pad-${i}`} />
              ))}

              {days.map((day) => {
                const key = format(day, 'yyyy-MM-dd');
                const dayTasks = tasks[key] || [];
                const isSelected = key === selectedDate;
                const isCurrentDay = isToday(day);
                const isSubmitted = submittedDays[key];

                let bg = 'var(--bg-card)';
                if (isSelected) bg = 'var(--accent-primary)';
                else if (isCurrentDay) bg = 'rgba(183, 201, 107, 0.1)';

                return (
                  <motion.div
                    key={key}
                    className={`cal-day ${isCurrentDay && !isSelected ? 'today' : ''} ${isSelected ? 'selected' : ''}`}
                    style={{ 
                      background: bg, border: isSelected ? 'none' : '1px solid var(--border-subtle)',
                      flexDirection: 'column', justifyContent: 'flex-start'
                    }}
                    whileHover={{ borderColor: 'var(--accent-primary)', y: -1 }}
                    transition={{ duration: 0.14 }}
                    onClick={() => { setSelectedDate(key); setActiveDate(key); }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', marginBottom: 4 }}>
                      <span style={{ fontSize: 13, fontWeight: 800, color: isSelected ? 'var(--text-inverse)' : 'var(--text-primary)' }}>{format(day, 'd')}</span>
                      {isSubmitted && <div style={{ width: 6, height: 6, borderRadius: '50%', background: isSelected ? 'var(--text-inverse)' : 'var(--color-success)' }} />}
                    </div>

                    <div style={{ display: 'flex', gap: 6, width: '100%', flexWrap: 'wrap', marginTop: 'auto' }}>
                      {dayTasks.length > 0 && (
                        <div style={{ flex: 1, height: 3, borderRadius: 2, background: 'rgba(183, 201, 107, 0.12)', overflow: 'hidden' }}>
                          <motion.div initial={{ width: 0 }} animate={{ width: `${(dayTasks.filter(t => t.completed).length / dayTasks.length) * 100}%` }}
                            style={{ height: '100%', background: isSelected ? 'var(--text-inverse)' : 'var(--accent-primary)' }} />
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                        {Object.keys(waterCompletions[key] || {}).length > 0 && (
                          <div style={{ color: isSelected ? 'var(--text-inverse)' : 'var(--accent-health)', display: 'flex' }} title="Hydration"><Icon icon="droplets" size={10} /></div>
                        )}
                        {(Boolean(workouts[key]?.exercises?.length || workouts[key]?.completed) || dayTasks.some(t => t.isGym)) && (
                          <div style={{ color: isSelected ? 'var(--text-inverse)' : 'var(--accent-secondary)', display: 'flex' }} title="Workout"><Icon icon="dumbbell" size={10} /></div>
                        )}
                        {(dietEntries[key] || []).length > 0 && (
                          <div style={{ color: isSelected ? 'var(--text-inverse)' : 'var(--color-success)', display: 'flex' }} title="Diet"><Icon icon="utensils" size={10} /></div>
                        )}
                        {(calendarEvents || []).some(e => (e.startDate || (e.start && e.start.split('T')[0])) === key) && (
                          <div style={{ color: isSelected ? 'var(--text-inverse)' : 'var(--color-info)', display: 'flex' }} title="Calendar"><Icon icon="calendar" size={10} /></div>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        ) : (
          /* Unified Weekly Planner Columns */
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: 12,
              overflowX: 'auto',
              paddingBottom: 8
            }}
          >
            {weekDays.map(day => {
              const key = format(day, 'yyyy-MM-dd');
              const dayTasks = tasks[key] || [];
              const isCurrentDay = isToday(day);
              const isSelected = key === selectedDate;
              const completedTasks = dayTasks.filter(t => t.completed).length;
              const dayWorkout = workouts[key];
              const dayHabitsDone = (habits || []).filter(h => habitLogs[key]?.[h.id]).length;

              return (
                <div 
                  key={key} 
                  onClick={() => { setSelectedDate(key); setActiveDate(key); }}
                  style={{
                    background: isSelected ? 'rgba(183, 201, 107, 0.1)' : 'var(--bg-card)',
                    border: isCurrentDay ? '1.5px solid var(--accent-primary)' : (isSelected ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)'),
                    borderRadius: 14,
                    padding: 14,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    minHeight: 380,
                    cursor: 'pointer',
                    transition: 'border-color 0.15s ease'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 800, color: isCurrentDay ? 'var(--accent-primary)' : 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                        {format(day, 'EEE')}
                      </div>
                      <div style={{ fontSize: 16, fontWeight: 900, color: 'var(--text-primary)' }}>
                        {format(day, 'MMM d')}
                      </div>
                    </div>
                    {isCurrentDay && (
                      <span className="badge" style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)', fontSize: 9, fontWeight: 800, padding: '2px 6px' }}>
                        TODAY
                      </span>
                    )}
                  </div>

                  {/* Summary badges */}
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: 10, fontWeight: 700 }}>
                    <span style={{ padding: '2px 6px', borderRadius: 4, background: 'rgba(255,255,255,0.05)', color: completedTasks === dayTasks.length && dayTasks.length > 0 ? '#10b981' : 'var(--text-secondary)' }}>
                      ✓ {completedTasks}/{dayTasks.length}
                    </span>
                    {habits.length > 0 && (
                      <span style={{ padding: '2px 6px', borderRadius: 4, background: 'rgba(183, 201, 107, 0.12)', color: 'var(--accent-primary)', display: 'inline-flex', alignItems: 'center', gap: 3 }}><Icon icon="target" size={10} /> {dayHabitsDone}/{habits.length}</span>
                    )}
                    {dayWorkout?.completed && (
                      <span style={{ padding: '2px 6px', borderRadius: 4, background: 'rgba(16,185,129,0.15)', color: '#10b981', display: 'inline-flex', alignItems: 'center', gap: 3 }}><Icon icon="dumbbell" size={10} /> Done</span>
                    )}
                  </div>

                  {/* Tasks list */}
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6, overflowY: 'auto', maxHeight: 250, paddingRight: 2 }}>
                    {(calendarEvents || []).filter(e => (e.startDate || (e.start && e.start.split('T')[0])) === key).map(evt => (
                      <div key={evt.id} style={{ padding: '4px 8px', borderRadius: 8, background: 'rgba(66, 133, 244, 0.12)', border: '1px solid rgba(66, 133, 244, 0.3)', fontSize: 11, color: '#60a5fa', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Icon icon="calendar" size={12} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600, flex: 1 }}>{evt.summary}</span>
                      </div>
                    ))}
                    {dayTasks.length === 0 ? (
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', fontStyle: 'italic', padding: '24px 4px', textAlign: 'center' }}>
                        No missions scheduled
                      </div>
                    ) : (
                      dayTasks.map(t => (
                        <div 
                          key={t.id}
                          style={{
                            padding: '6px 8px',
                            borderRadius: 8,
                            background: 'var(--bg-elevated)',
                            border: '1px solid var(--border-subtle)',
                            fontSize: 12,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            opacity: t.completed ? 0.6 : 1
                          }}
                        >
                          <div style={{ width: 6, height: 6, borderRadius: '50%', background: t.completed ? '#10b981' : (t.priority === 'High' ? 'var(--priority-high)' : 'var(--accent-primary)'), flexShrink: 0 }} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textDecoration: t.completed ? 'line-through' : 'none', flex: 1, color: 'var(--text-primary)' }}>
                            {t.title}
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Quick add */}
                  <button
                    className="btn btn-ghost btn-xs"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedDate(key);
                      setActiveDate(key);
                      setEditTask(null);
                      setShowModal(true);
                    }}
                    style={{ width: '100%', border: '1px dashed var(--border-subtle)', padding: 6, fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', borderRadius: 8 }}
                  >
                    + Add Task
                  </button>
                </div>
              );
            })}
          </motion.div>
        )}

        {/* Legend */}
        <div className="card" style={{ padding: '8px 16px', flexShrink: 0, display: 'flex', gap: 18, fontSize: 11, color: 'var(--text-muted)', flexWrap: 'wrap', justifyContent: 'center', background: 'rgba(255,255,255,0.02)' }}>
          {[
            { color: 'var(--accent-primary)', label: 'Today', type: 'box' },
            { color: 'var(--color-success)', label: 'Submitted', type: 'dot' },
            { color: 'var(--accent-primary)', label: 'Tasks', type: 'dot' },
            { color: '#0ea5e9', label: 'Water', type: 'dot' },
            { color: '#10b981', label: 'Diet Logged', type: 'dot' },
          ].map((l) => (
            <div key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {l.type === 'dot' ? (
                <div style={{ width: 6, height: 6, borderRadius: '50%', background: l.color }} />
              ) : (
                <div style={{ width: 12, height: 12, borderRadius: 3, background: 'rgba(183, 201, 107, 0.12)', border: `1px solid ${l.color}` }} />
              )}
              <span style={{ fontWeight: 600 }}>{l.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Day detail panel */}
      <motion.div
        className="calendar-detail-panel"
        initial={{ opacity: 0, x: 16 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.06 }}
      >
        <div className="card calendar-detail-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexShrink: 0 }}>
            <div>
              <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--text-primary)', letterSpacing: -0.4 }}>
                {isToday(sel) ? 'Today' : format(sel, 'EEEE')}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 500 }}>{format(sel, 'MMMM d, yyyy')}</div>
            </div>
            {isSelectedToday && !submittedDays[selectedDate] && (
              <button
                className="btn btn-primary btn-sm"
                onClick={() => { setEditTask(null); setShowModal(true); }}
                style={{ borderRadius: 9, padding: '6px 12px' }}
              >
                <Plus size={14} /> Task
              </button>
            )}
          </div>

          <div className="calendar-detail-scroll">
          {/* Detailed Stats */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div style={{ padding: '10px 12px', background: 'var(--bg-elevated)', borderRadius: 12, border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: 9, fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 2 }}>Focus Time</div>
              <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--accent-primary)' }}>
                {formatTimeShort(selectedTasks.reduce((acc, t) => acc + (t.timeTaken || 0), 0))}
              </div>
            </div>
            <div style={{ padding: '10px 12px', background: 'var(--bg-elevated)', borderRadius: 12, border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: 9, fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 2 }}>Hydration</div>
              <div style={{ fontSize: 15, fontWeight: 800, color: '#0ea5e9' }}>
                {(() => {
                   const snap = useStore.getState().getDailySnapshot(selectedDate);
                   return `${snap.water.completedCount}/${snap.water.totalCount}`;
                })()}
              </div>
            </div>
            {/* Detailed Daily Snapshot Overview */}
            {(() => {
              const snap = useStore.getState().getDailySnapshot(selectedDate);
              return (
                <div style={{ gridColumn: 'span 2', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  
                  {/* Health Score & Energy Balance Row */}
                  <div style={{ padding: '10px 12px', background: 'rgba(183, 201, 107, 0.08)', borderRadius: 12, border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
                      <span style={{ fontSize: 9, fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.4 }}>Daily Health Grade</span>
                      <span style={{ fontSize: 9, fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.4 }}>Energy Balance</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                      <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--accent-primary)', flexShrink: 0 }}>
                        Grade {snap.grade} <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>({snap.score}/100)</span>
                      </div>
                      <div style={{ fontSize: 11, fontWeight: 600, color: snap.energySummary?.hasFoodLogged ? (snap.energySummary.netCalories <= 0 ? '#10b981' : '#f59e0b') : 'var(--text-secondary)', textAlign: 'right', minWidth: 0 }}>
                        {snap.energySummary?.balanceLabel || 'No food logged'}
                      </div>
                    </div>
                  </div>

                  {/* Workout & Walking Activity Card */}
                  <div style={{ padding: '10px 12px', background: 'var(--bg-elevated)', borderRadius: 12, border: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{ padding: 6, background: 'rgba(34,197,94,0.1)', borderRadius: 8, color: 'var(--color-success)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon icon="dumbbell" size={16} /></div>
                      <div>
                        <div style={{ fontSize: 9, fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Physical Activity</div>
                        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)' }}>
                          {snap.workout.completed 
                            ? `${snap.workout.name} (${snap.workout.volumeKg.toLocaleString()}kg)` 
                            : (snap.workout.name?.toLowerCase().includes('rest') 
                                ? 'Rest / Recovery Day' 
                                : (snap.workout.completedSets > 0 
                                    ? `${snap.workout.name} (In Progress: ${snap.workout.completedSets}/${snap.workout.totalSets} sets)` 
                                    : 'No workout completed'))}
                          {snap.walking.steps > 0 && ` · ${snap.walking.steps.toLocaleString()} steps (~${snap.walking.calories} kcal)`}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Diet Nutrition Card */}
                  <div style={{ padding: '10px 12px', background: 'var(--bg-elevated)', borderRadius: 12, border: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <div style={{ padding: 6, background: 'rgba(16,185,129,0.1)', borderRadius: 8, color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Icon icon="utensils" size={16} /></div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 9, fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Nutrition Intake</div>
                        <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                          {snap.diet.calories} kcal · P: {snap.diet.protein}g · C: {snap.diet.carbs}g · F: {snap.diet.fat}g
                        </div>
                      </div>
                    </div>
                    <button 
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setDietActiveDate(selectedDate);
                        setPage('diet');
                      }}
                      style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent-primary)', whiteSpace: 'nowrap', padding: '4px 8px', flexShrink: 0 }}
                    >
                      Diet OS →
                    </button>
                  </div>

                  {/* Connected Google Calendar Events */}
                  {(() => {
                    const selectedCalEvents = (calendarEvents || []).filter(e => (e.startDate || (e.start && e.start.split('T')[0])) === selectedDate);
                    if (selectedCalEvents.length === 0) return null;
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '12px 14px', background: 'rgba(66, 133, 244, 0.06)', border: '1px solid rgba(66, 133, 244, 0.25)', borderRadius: 14 }}>
                        <div style={{ fontSize: 9, fontWeight: 800, color: '#60a5fa', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Icon icon="calendar" size={12} /> Google Calendar Events ({selectedCalEvents.length})
                        </div>
                        {selectedCalEvents.map(evt => (
                          <div key={evt.id} style={{ padding: '6px 10px', background: 'var(--bg-elevated)', borderRadius: 8, fontSize: 11, border: '1px solid var(--border-subtle)' }}>
                            <div style={{ fontWeight: 800, color: 'var(--text-primary)' }}>{evt.summary}</div>
                            <div style={{ fontSize: 10, color: 'var(--text-secondary)', marginTop: 2 }}>
                              {evt.isAllDay ? 'All Day' : (evt.start ? new Date(evt.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '')}
                              {evt.location ? ` · ${evt.location}` : ''}
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}

                  {/* Multi-Module Projects & Study Integration */}
                  {(() => {
                    const dueProjects = (projects || []).filter(p => p.deadline === selectedDate);
                    const dateStudySessions = (studySessions || []).filter(s => s.date === selectedDate);
                    const totalEstimatedMins = (selectedTasks || []).reduce((acc, t) => acc + (Number(t.estimatedMinutes) || 30), 0) + dateStudySessions.reduce((acc, s) => acc + (Number(s.durationMinutes) || 0), 0);
                    const isOverloaded = totalEstimatedMins > 8 * 60;

                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {isOverloaded && (
                          <div style={{ padding: '8px 12px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: 10, fontSize: 11, color: 'var(--color-danger)', display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
⚠️ Schedule Warning: {Math.round(totalEstimatedMins / 60)}h workload exceeds 8h capacity
                          </div>
                        )}

                        {dueProjects.length > 0 && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <div style={{ fontSize: 9, fontWeight: 800, color: 'var(--status-danger, #D47C69)', textTransform: 'uppercase' }}>Project Deadlines Today</div>
                            {dueProjects.map(p => (
                              <div key={p.id} style={{ padding: '6px 10px', background: 'rgba(236,72,153,0.08)', border: '1px solid rgba(236,72,153,0.2)', borderRadius: 8, fontSize: 11, fontWeight: 700, color: 'var(--text-primary)' }}>
<Icon icon="folder-kanban" size={12} /> {p.title} ({p.category})
                              </div>
                            ))}
                          </div>
                        )}

                        {dateStudySessions.length > 0 && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <div style={{ fontSize: 9, fontWeight: 800, color: '#3b82f6', textTransform: 'uppercase' }}>Study Sessions Logged</div>
                            {dateStudySessions.map(s => (
                              <div key={s.id} style={{ padding: '6px 10px', background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.2)', borderRadius: 8, fontSize: 11, display: 'flex', justifyContent: 'space-between' }}>
                                <span><Icon icon="graduation-cap" size={12} /> {s.subject} {s.topicsCovered && '(' + s.topicsCovered + ')'}</span>
                                <strong>{s.durationMinutes}m</strong>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                </div>
              );
            })()}
          </div>

          {/* Neural Scratchpad */}
          {(quickNotes[selectedDate] || []).length > 0 && (
            <div style={{ marginBottom: 20 }}>
               <div style={{ fontSize: 9, fontWeight: 900, color: 'var(--accent-primary)', textTransform: 'uppercase', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Sparkles size={10} /> Neural Scratchpad
               </div>
               <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {quickNotes[selectedDate].map((note) => (
                    <div key={note.id} style={{ padding: '10px 12px', background: 'var(--bg-elevated)', borderRadius: 12, border: '1px solid var(--border-subtle)', position: 'relative' }}>
                      <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.4, paddingRight: 20 }}>{note.text}</div>
                      <button 
                        onClick={() => deleteQuickNote(selectedDate, note.id)}
                        style={{ position: 'absolute', top: 10, right: 10, background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}
                      >
                        <Trash2 size={10} />
                      </button>
                    </div>
                  ))}
               </div>
            </div>
          )}

          {/* Tasks List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <AnimatePresence>
              {selectedTasks.map((task, i) => (
                <motion.div
                  key={task.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ delay: i * 0.04 }}
                >
                  <TaskCard 
                    task={task} 
                    date={selectedDate} 
                    onEdit={(t) => { setEditTask(t); setShowModal(true); }} 
                    isReadOnly={!isSelectedToday || submittedDays[selectedDate]}
                    compact={true}
                  />
                </motion.div>
              ))}
            </AnimatePresence>
            {selectedTasks.length === 0 && (
              <div style={{ textAlign: 'center', padding: '18px 12px', marginTop: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}><Icon icon="calendar" size={28} className="text-muted opacity-60" /></div>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>No tasks recorded</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>Planning is the first step to victory.</div>
              </div>
            )}
          </div>
          </div>

          <button
            className="btn btn-ghost btn-sm"
            style={{ marginTop: 10, width: '100%', borderRadius: 10, fontWeight: 700, padding: '8px', flexShrink: 0 }}
            onClick={() => { setActiveDate(selectedDate); setPage('today'); }}
          >
            OPEN FULL VIEW →
          </button>
        </div>
      </motion.div>

      <TaskModal isOpen={showModal} onClose={() => { setShowModal(false); setEditTask(null); }} task={editTask} date={selectedDate} />
    </div>
  );
}
