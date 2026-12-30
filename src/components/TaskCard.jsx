import { useState, useEffect, useRef } from 'react';
import { Check, Edit2, Trash2, Copy, MoveRight, Clock, GripVertical, Play, Square, Target, CheckSquare, ChevronDown, ChevronUp } from './common/icons';
import { useStore } from '../store/useStore';
import { useShallow } from 'zustand/react/shallow';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

const PRIORITY_COLORS = {
  Low: 'var(--priority-low)',
  Medium: 'var(--priority-medium)',
  High: 'var(--priority-high)',
};

const CATEGORY_CLASS = {
  Work: 'tag-work', Personal: 'tag-personal', Health: 'tag-health',
  Learning: 'tag-learning', Creative: 'tag-creative', Social: 'tag-social',
  Finance: 'tag-finance', Other: 'tag-other',
};


const formatTime = (seconds) => {
  if (!seconds) return '0s';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
};

const to24HourTime = (raw) => {
  if (!raw) return '';
  if (/^\d{2}:\d{2}$/.test(raw)) return raw;
  const match = String(raw).trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return '';
  let hour = parseInt(match[1], 10);
  const minute = match[2];
  const period = match[3].toUpperCase();
  if (period === 'PM' && hour !== 12) hour += 12;
  if (period === 'AM' && hour === 12) hour = 0;
  return `${String(hour).padStart(2, '0')}:${minute}`;
};

export default function TaskCard({ task, date, onEdit, isReadOnly = false, compact = false }) {
  const { 
    deleteTask, duplicateTask, postponeTask, setTaskReminder,
    activeTimer, startTimer, stopTimer, toggleTaskComplete, updateTask 
  } = useStore(
    useShallow((s) => ({
      deleteTask: s.deleteTask,
      duplicateTask: s.duplicateTask,
      postponeTask: s.postponeTask,
      setTaskReminder: s.setTaskReminder,
      activeTimer: s.activeTimer,
      startTimer: s.startTimer,
      stopTimer: s.stopTimer,
      toggleTaskComplete: s.toggleTaskComplete,
      updateTask: s.updateTask,
    }))
  );
  
  const [isDeleting, setIsDeleting] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [showSubtasks, setShowSubtasks] = useState(false);
  const [tempTime, setTempTime] = useState(() => to24HourTime(task.reminderAt));
  const deleteTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current);
    };
  }, []);

  const isActive = activeTimer?.id === task.id;

  const subtasksList = task.subtasks || [];
  const completedSubtasksCount = subtasksList.filter(s => s.completed).length;

  const handleToggleSubtask = (stId, e) => {
    e.stopPropagation();
    const updated = subtasksList.map(s => s.id === stId ? { ...s, completed: !s.completed } : s);
    const newCompletedCount = updated.filter(s => s.completed).length;
    const pct = updated.length > 0 ? Math.round((newCompletedCount / updated.length) * 100) : task.progress;
    updateTask(task.id, date, { subtasks: updated, progress: pct });
  };

  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const isCurrentDay = date === todayStr;

  useEffect(() => {
    if (!isActive) return;
    const interval = setInterval(() => {
      setElapsed(Math.floor((Date.now() - activeTimer.startTime) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, [isActive, activeTimer]);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id, disabled: isReadOnly || isActive });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
    zIndex: isDragging ? 999 : undefined,
  };

  const catClass = CATEGORY_CLASS[task.category] || 'tag-other';

  return (
    <motion.div
      ref={setNodeRef}
      style={style}
      className={`task-card-premium ${task.completed ? 'completed' : ''} ${isActive ? 'timer-active' : ''}`}
      initial={{ opacity: 0, x: -10 }}
      animate={{ 
        opacity: isDeleting ? 0 : 1, 
        x: isDeleting ? 10 : 0,
        scale: isActive ? 1.02 : 1,
        boxShadow: isActive ? 'var(--shadow-md)' : (task.completed ? 'none' : 'var(--shadow-sm)'),
        background: isActive 
          ? 'var(--bg-elevated)' 
          : (task.completed ? 'var(--bg-card)' : 'var(--bg-card)'),
        border: isActive ? '1.5px solid var(--accent-primary)' : (task.completed ? '1px solid rgba(34,197,94,0.2)' : '1px solid var(--border-subtle)')
      }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
    >
      {/* Visual Indicator Header */}
      <div style={{ height: 4, width: '100%', background: 'var(--bg-elevated)', position: 'absolute', top: 0, left: 0 }}>
        <motion.div 
          initial={{ width: 0 }}
          animate={{ width: `${task.progress || (task.completed ? 100 : 0)}%` }}
          style={{ height: '100%', background: task.completed ? 'var(--color-success)' : PRIORITY_COLORS[task.priority] }}
        />
      </div>

      <div className={`task-card-content-wrapper ${compact ? 'compact' : ''}`}>
        
        {/* Left Section: Completion Check + Timer */}
        {!compact && (
          <div className="task-card-left" style={{ gap: 8 }}>
            <button
              type="button"
              disabled={isReadOnly}
              aria-label={task.completed ? `Mark "${task.title || task.text}" incomplete` : `Mark "${task.title || task.text}" complete`}
              aria-pressed={Boolean(task.completed)}
              className={`task-check-premium ${task.completed ? 'checked' : ''}`}
              onClick={() => {
                if (!isReadOnly) toggleTaskComplete(task.id, date);
              }}
              title={task.completed ? 'Mark incomplete' : 'Mark complete'}
            >
              {task.completed && <Check size={16} strokeWidth={3} />}
            </button>
            {!task.completed && !isReadOnly && (
              !isActive ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-icon task-play-btn"
                  onClick={() => startTimer(task.id, 'task', date)}
                  title="Start focus timer"
                  aria-label="Start focus timer"
                >
                  <Play size={15} fill="currentColor" />
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary btn-icon task-stop-btn"
                  onClick={() => stopTimer()}
                  title="Stop timer & complete task"
                  aria-label="Stop timer"
                >
                  <Square size={14} fill="currentColor" />
                </button>
              )
            )}
            {isActive && (
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                className="task-timer-display"
              >
                {formatTime(elapsed)}
              </motion.div>
            )}
          </div>
        )}

        {/* Middle Section: Intelligence */}
        <div className="task-card-middle">
          <div className="task-card-header">
            <div style={{ flex: 1 }}>
              <div className="task-field-label">Mission Title</div>
              <h3 className={`task-title-text ${task.completed ? 'completed' : ''}`}>
                {task.text || task.title}
              </h3>
            </div>
            {task.timeTaken > 0 && !isActive && (
              <div className="task-time-invested">
                 <div className="task-field-label">Time Invested</div>
                 <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                   <span className="task-time-badge" style={{ 
                     background: task.estimatedTime && (task.timeTaken / 60) > task.estimatedTime ? 'rgba(212, 124, 105, 0.12)' : 'rgba(183, 201, 107, 0.12)',
                     color: task.estimatedTime && (task.timeTaken / 60) > task.estimatedTime ? 'var(--color-danger)' : 'var(--accent-primary)'
                   }}>
                    ⏱ {formatTime(task.timeTaken)}
                   </span>
                   {task.estimatedTime > 0 && (
                     <span style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-muted)' }}>
                       / {task.estimatedTime}m est.
                     </span>
                   )}
                 </div>
              </div>
            )}
          </div>
          
          {task.description && (
            <div className="task-description-container">
              <div className="task-field-label">Protocol Brief</div>
              <p className="task-description-text">
                {task.description}
              </p>
            </div>
          )}

          <div className="task-metadata-row">
            <div className="task-meta-item">
               <div className="task-field-label">Classification</div>
               <span className={`task-tag-premium ${catClass}`}>{task.category}</span>
            </div>
            
            <div className="task-meta-item">
               <div className="task-field-label">Priority</div>
               <span className="task-priority-badge" style={{ color: PRIORITY_COLORS[task.priority] }}>
                <div style={{ width: 6, height: 6, borderRadius: '50%', background: PRIORITY_COLORS[task.priority] }} />
                {task.priority}
               </span>
            </div>

            {task.dueTime && !task.completed && (
              <div className="task-meta-item">
                 <div className="task-field-label">Due Time</div>
                 <span className="task-deadline-badge" style={{ fontSize: 10, fontWeight: 800, color: 'var(--accent-secondary)', display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(167,139,250,0.08)', padding: '3px 10px', borderRadius: 6 }}>
                  <Target size={12} /> {task.dueTime}
                 </span>
              </div>
            )}

            {task.reminderAt && !task.completed && (
              <div className="task-meta-item">
                 <div className="task-field-label">Reminder</div>
                 <span className="task-reminder-badge">
                  <Clock size={12} /> {task.reminderAt}
                 </span>
              </div>
            )}

            {subtasksList.length > 0 && (
              <div className="task-meta-item">
                <div className="task-field-label">Checklist</div>
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() => setShowSubtasks(!showSubtasks)}
                  style={{
                    fontSize: 10,
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    background: completedSubtasksCount === subtasksList.length ? 'rgba(114, 169, 154, 0.15)' : 'rgba(183, 201, 107, 0.1)',
                    color: completedSubtasksCount === subtasksList.length ? 'var(--status-success)' : 'var(--accent-primary)',
                    padding: '3px 8px',
                    borderRadius: 6
                  }}
                >
                  <CheckSquare size={12} />
                  <span>{completedSubtasksCount}/{subtasksList.length} subtasks</span>
                  {showSubtasks ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                </button>
              </div>
            )}
          </div>

          {/* Subtasks Accordion */}
          {showSubtasks && subtasksList.length > 0 && (
            <div style={{ marginTop: 12, padding: 10, background: 'var(--bg-elevated)', borderRadius: 10, border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {subtasksList.map(st => (
                <div 
                  key={st.id}
                  onClick={(e) => handleToggleSubtask(st.id, e)}
                  style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', padding: '4px 6px', borderRadius: 6 }}
                >
                  <div style={{
                    width: 16, height: 16, borderRadius: 4,
                    border: st.completed ? 'none' : '1.5px solid var(--border-default)',
                    background: st.completed ? 'var(--color-success)' : 'transparent',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: 'var(--text-inverse)', fontSize: 10, fontWeight: 900, flexShrink: 0
                  }}>
                    {st.completed ? '✓' : ''}
                  </div>
                  <span style={{
                    fontSize: 12,
                    color: st.completed ? 'var(--text-muted)' : 'var(--text-primary)',
                    textDecoration: st.completed ? 'line-through' : 'none'
                  }}>
                    {st.title}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Section: Operational Clusters */}
        <div className="task-card-right">
          {!isReadOnly && !isActive && (
            <div className="task-action-cluster" style={{ flexDirection: compact ? 'row' : 'column' }}>
              <div className="task-action-row">
                {!compact && !task.completed && isCurrentDay && (
                  <div style={{ position: 'relative' }}>
                    <button className="btn btn-ghost btn-icon btn-sm action-btn" 
                      style={{ color: task.reminderAt ? 'var(--accent-primary)' : 'var(--text-muted)' }} 
                      onClick={() => {
                        setTempTime(to24HourTime(task.reminderAt));
                        setShowTimePicker(!showTimePicker);
                      }}
                      title="Set Reminder"
                      aria-label="Set reminder"
                    >
                      <Clock size={16} />
                    </button>
                    <AnimatePresence>
                      {showTimePicker && (
                        <motion.div 
                          initial={{ opacity: 0, y: 10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
                          className="reminder-popover"
                        >
                          <div className="popover-title">Mission Reminder</div>
                          <input 
                            type="time" 
                            className="form-input" 
                            value={tempTime} 
                            onChange={(e) => setTempTime(e.target.value)} 
                          />
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={() => {
                              if (tempTime) {
                                const [h, m] = tempTime.split(':');
                                const hour = parseInt(h);
                                const ampm = hour >= 12 ? 'PM' : 'AM';
                                const h12 = hour % 12 || 12;
                                const timeStr = `${h12 < 10 ? '0' + h12 : h12}:${m} ${ampm}`;
                                setTaskReminder(date, task.id, timeStr);
                              } else {
                                setTaskReminder(date, task.id, '');
                              }
                              setShowTimePicker(false);
                              toast.success('Reminder armed ⏱');
                            }}>Arm</button>
                            <button className="btn btn-ghost btn-sm" onClick={() => setShowTimePicker(false)}>X</button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}
                {!compact && isCurrentDay && !task.completed && (
                  <button className="btn btn-ghost btn-icon btn-sm action-btn" style={{ color: 'var(--accent-secondary)' }} 
                    onClick={() => {
                      const nextDate = new Date(date + 'T12:00:00');
                      nextDate.setDate(nextDate.getDate() + 1);
                      const toDate = nextDate.toLocaleDateString('en-CA');
                      postponeTask(task.id, date, toDate);
                      toast.success('Mission postponed');
                    }}
                    title="Postpone to Tomorrow"
                  >
                    <MoveRight size={16} />
                  </button>
                )}
              </div>
              <div className="task-action-row">
                <button className="btn btn-ghost btn-icon btn-sm action-btn" onClick={() => onEdit(task)} title="Edit Mission"><Edit2 size={compact ? 12 : 16} /></button>
                {!compact && <button className="btn btn-ghost btn-icon btn-sm action-btn" onClick={() => duplicateTask(task.id, date)} title="Duplicate Mission"><Copy size={16} /></button>}
                <button className="btn btn-ghost btn-icon btn-sm action-btn" style={{ color: 'var(--color-danger)' }} 
                  onClick={() => {
                    setIsDeleting(true);
                    deleteTimerRef.current = setTimeout(() => deleteTask(task.id, date), 250);
                  }}
                  title="Delete task"
                  aria-label="Delete task"
                >
                  <Trash2 size={compact ? 12 : 16} />
                </button>
              </div>
              {!compact && <div {...attributes} {...listeners} className="drag-handle" title="Reorder Mission">
                <GripVertical size={20} />
              </div>}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
