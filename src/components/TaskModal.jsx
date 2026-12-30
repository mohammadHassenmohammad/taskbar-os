import { useState, useEffect } from 'react';
import { X, Save } from './common/icons';
import { useStore, CATEGORIES } from '../store/useStore';
import { useShallow } from 'zustand/react/shallow';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';

const PRIORITIES = ['Low', 'Medium', 'High'];
const PRIORITY_COLORS = { Low: 'var(--priority-low)', Medium: 'var(--priority-medium)', High: 'var(--priority-high)' };

const buildInitialForm = (task) => task ? {
  title: task.title || '',
  description: task.description || '',
  priority: task.priority || 'Medium',
  category: task.category || 'Work',
  dueTime: task.dueTime || '',
  progress: task.progress || 0,
  estimatedTime: task.estimatedTime || 0,
  subtasks: Array.isArray(task.subtasks) ? task.subtasks : [],
} : {
  title: '',
  description: '',
  priority: 'Medium',
  category: 'Work',
  dueTime: '',
  progress: 0,
  estimatedTime: 0,
  subtasks: [],
};

export default function TaskModal({ isOpen, onClose, task = null, date }) {
  const { addTask, updateTask } = useStore(useShallow((s) => ({ addTask: s.addTask, updateTask: s.updateTask })));
  const isEdit = Boolean(task);

  const [subtaskInput, setSubtaskInput] = useState('');
  const [form, setForm] = useState(() => buildInitialForm(task));

  useEffect(() => {
    if (isOpen) {
      setForm(buildInitialForm(task));
      setSubtaskInput('');
    }
  }, [isOpen, task]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error('Title is required');
      return;
    }
    const cleanForm = {
      ...form,
      title: form.title.trim(),
      estimatedTime: Math.max(0, Number(form.estimatedTime) || 0),
    };
    if (isEdit) {
      updateTask(task.id, date, cleanForm);
      toast.success('Task updated!');
    } else {
      addTask(cleanForm, date);
      toast.success('Task created! +XP on completion');
    }
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="modal-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.div
            className="modal"
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 20 }}
            transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
          >
            <div className="modal-header">
              <h2 className="modal-title">{isEdit ? 'Edit Task' : 'New Task'}</h2>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={onClose}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                {/* Title */}
                <div className="form-group">
                  <label className="form-label">Title *</label>
                  <input
                    className="form-input"
                    placeholder="What needs to be done?"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    autoFocus
                  />
                </div>

                {/* Description */}
                <div className="form-group">
                  <label className="form-label">Description</label>
                  <textarea
                    className="form-textarea"
                    placeholder="Add more details..."
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                  />
                </div>

                {/* Subtasks */}
                <div className="form-group">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <label className="form-label" style={{ margin: 0 }}>Subtasks & Action Items ({(form.subtasks || []).length})</label>
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Add subtask and press Enter..."
                      value={subtaskInput}
                      onChange={(e) => setSubtaskInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (subtaskInput.trim()) {
                            setForm({
                              ...form,
                              subtasks: [...(form.subtasks || []), { id: `st_${Date.now()}`, title: subtaskInput.trim(), completed: false }]
                            });
                            setSubtaskInput('');
                          }
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        if (subtaskInput.trim()) {
                          setForm({
                            ...form,
                            subtasks: [...(form.subtasks || []), { id: `st_${Date.now()}`, title: subtaskInput.trim(), completed: false }]
                          });
                          setSubtaskInput('');
                        }
                      }}
                    >
                      Add
                    </button>
                  </div>
                  {(form.subtasks || []).length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 150, overflowY: 'auto' }}>
                      {form.subtasks.map((st, idx) => (
                        <div key={st.id || idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 10px', background: 'var(--bg-elevated)', borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', flex: 1, minWidth: 0, margin: 0 }}>
                            <input
                              type="checkbox"
                              checked={st.completed}
                              onChange={(e) => {
                                const updated = [...form.subtasks];
                                updated[idx] = { ...st, completed: e.target.checked };
                                setForm({ ...form, subtasks: updated });
                              }}
                              style={{ accentColor: 'var(--accent-primary)' }}
                            />
                            <span style={{ fontSize: 13, textDecoration: st.completed ? 'line-through' : 'none', color: st.completed ? 'var(--text-muted)' : 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {st.title}
                            </span>
                          </label>
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon btn-xs text-danger"
                            onClick={() => {
                              const updated = form.subtasks.filter((_, i) => i !== idx);
                              setForm({ ...form, subtasks: updated });
                            }}
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Row: Priority + Category */}
                <div className="grid-2" style={{ gap: 12 }}>
                  <div className="form-group">
                    <label className="form-label">Priority</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {PRIORITIES.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setForm({ ...form, priority: p })}
                          style={{
                            flex: 1,
                            padding: '7px 8px',
                            borderRadius: 'var(--radius-md)',
                            border: `2px solid ${form.priority === p ? PRIORITY_COLORS[p] : 'var(--border-default)'}`,
                            background: form.priority === p ? `${PRIORITY_COLORS[p]}18` : 'transparent',
                            color: form.priority === p ? PRIORITY_COLORS[p] : 'var(--text-muted)',
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: 'pointer',
                            transition: 'transform 0.15s ease, opacity 0.15s ease, background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease',
                            fontFamily: 'var(--font-sans)',
                          }}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Category</label>
                    <select
                      className="form-select"
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Row: Due Time + Progress */}
                <div className="grid-2" style={{ gap: 12 }}>
                  <div className="form-group">
                    <label className="form-label">Due Time</label>
                    <input
                      type="time"
                      className="form-input"
                      value={form.dueTime}
                      onChange={(e) => setForm({ ...form, dueTime: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Est. Time (min)</label>
                    <input
                      type="number"
                      min={0}
                      max={1440}
                      className="form-input"
                      placeholder="e.g. 30"
                      value={form.estimatedTime || ''}
                      onChange={(e) => setForm({ ...form, estimatedTime: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Progress ({form.progress}%)</label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={form.progress}
                    onChange={(e) => setForm({ ...form, progress: Number(e.target.value) })}
                    style={{ width: '100%', marginTop: 8, accentColor: 'var(--accent-primary)' }}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
                <button type="submit" className="btn btn-primary">
                  <Save size={14} />
                  {isEdit ? 'Save Changes' : 'Create Task'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
