import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useStore } from '../store/useStore';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  BookOpen, Plus, Search, Calendar, Star, Pin, Trash2, Edit3, 
  Sparkles, Download, Check, X, Tag, Heart, Flame, Clock, 
  Smile, Filter, ChevronLeft, ChevronRight, BarChart2, Lightbulb,
  Maximize2, Minimize2, Save, Undo, Redo, Share2, Layers, CheckSquare,
  Dumbbell, FolderKanban, Shield, FileText, ArrowRight, Eye, RefreshCw
} from 'lucide-react';
import { 
  format, parseISO, startOfMonth, endOfMonth, eachDayOfInterval, 
  isSameMonth, isSameDay, addMonths, subMonths, startOfWeek, endOfWeek 
} from 'date-fns';
import toast from 'react-hot-toast';
import { 
  DEFAULT_DIARY_CATEGORIES, 
  DIARY_MOODS, 
  calculateDiaryStats, 
  queryDiaryEntries, 
  calculateTextMetrics, 
  exportEntryToMarkdown, 
  exportEntriesCollectionToMarkdown 
} from '../lib/diaryService';
import { generateWritingAssistance, AI_ASSISTANT_MODES } from '../lib/diaryAIService';

export default function Diary() {
  const { 
    diaryEntries = [], 
    diaryCategories = DEFAULT_DIARY_CATEGORIES, 
    diaryDraft, 
    diaryReflectionPrompts = [],
    addDiaryEntry, 
    updateDiaryEntry, 
    deleteDiaryEntry, 
    saveDiaryDraft, 
    clearDiaryDraft,
    toggleFavoriteDiary, 
    togglePinDiary, 
    addDiaryCategory, 
    updateDiaryCategory, 
    deleteDiaryCategory,
    activeDate,
    tasks = {},
    workouts = {},
    projects = []
  } = useStore();

  // Active view: 'dashboard' | 'timeline' | 'calendar' | 'reflection' | 'stats' | 'categories'
  const [activeTab, setActiveTab] = useState('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedTag, setSelectedTag] = useState('all');
  const [selectedMood, setSelectedMood] = useState('all');
  const [calendarMonth, setCalendarMonth] = useState(new Date());

  // Editor Modal State
  const [editorOpen, setEditorOpen] = useState(false);
  const [distractionFree, setDistractionFree] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState(null); // null means new entry

  // Editor Fields
  const [entryTitle, setEntryTitle] = useState('');
  const [entryContent, setEntryContent] = useState('');
  const [entryDate, setEntryDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [entryTime, setEntryTime] = useState(format(new Date(), 'HH:mm'));
  const [entryCategory, setEntryCategory] = useState('daily_journal');
  const [entryMood, setEntryMood] = useState('productive');
  const [entryTagsInput, setEntryTagsInput] = useState('');
  const [entryFavorite, setEntryFavorite] = useState(false);
  const [entryPinned, setEntryPinned] = useState(false);
  const [entryPrivateNotes, setEntryPrivateNotes] = useState('');
  const [showPrivateNotes, setShowPrivateNotes] = useState(false);
  const [linkedTasks, setLinkedTasks] = useState([]);
  const [linkedWorkouts, setLinkedWorkouts] = useState([]);

  // Auto-save & Status
  const [autoSaveStatus, setAutoSaveStatus] = useState('saved'); // 'saved' | 'saving' | 'draft'
  const [lastSavedTime, setLastSavedTime] = useState(null);
  const autoSaveTimerRef = useRef(null);
  const editorTextareaRef = useRef(null);

  // AI Assistant State
  const [aiAssistantOpen, setAiAssistantOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState(null);
  const [aiMode, setAiMode] = useState(AI_ASSISTANT_MODES.IMPROVE_CLARITY);

  // Guided Daily Reflection State
  const [reflectionAnswers, setReflectionAnswers] = useState({});

  // Category Manager State
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#6366f1');
  const [newCatDesc, setNewCatDesc] = useState('');

  // Statistics
  const stats = useMemo(() => calculateDiaryStats(diaryEntries), [diaryEntries]);

  // Unique Tags List
  const allTags = useMemo(() => {
    const set = new Set();
    diaryEntries.forEach(e => {
      (e.tags || []).forEach(t => set.add(t));
    });
    return Array.from(set);
  }, [diaryEntries]);

  // Today's entries
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const todayEntries = useMemo(() => {
    return diaryEntries.filter(e => !e.isDraft && e.date === todayStr);
  }, [diaryEntries, todayStr]);

  // Filtered entries for timeline
  const filteredEntries = useMemo(() => {
    return queryDiaryEntries(diaryEntries, {
      query: searchQuery,
      categoryId: selectedCategory,
      tag: selectedTag,
      mood: selectedMood
    });
  }, [diaryEntries, searchQuery, selectedCategory, selectedTag, selectedMood]);

  // Pinned entries
  const pinnedEntries = useMemo(() => {
    return diaryEntries.filter(e => !e.isDraft && e.pinned);
  }, [diaryEntries]);

  // Favorite entries
  const favoriteEntries = useMemo(() => {
    return diaryEntries.filter(e => !e.isDraft && e.favorite);
  }, [diaryEntries]);

  // Text metrics for active editor
  const textMetrics = useMemo(() => {
    return calculateTextMetrics(entryContent);
  }, [entryContent]);

  // Auto-save logic
  useEffect(() => {
    if (!editorOpen || (!entryTitle.trim() && !entryContent.trim())) return;

    setAutoSaveStatus('saving');
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);

    autoSaveTimerRef.current = setTimeout(() => {
      saveDiaryDraft({
        id: editingEntryId || 'current_draft',
        title: entryTitle,
        content: entryContent,
        date: entryDate,
        time: entryTime,
        categoryId: entryCategory,
        mood: entryMood,
        tags: entryTagsInput.split(',').map(t => t.trim().toLowerCase()).filter(Boolean),
        favorite: entryFavorite,
        pinned: entryPinned,
        privateNotes: entryPrivateNotes,
        reflectionAnswers
      });
      setAutoSaveStatus('draft');
      setLastSavedTime(format(new Date(), 'HH:mm:ss'));
    }, 2000);

    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [entryTitle, entryContent, entryCategory, entryMood, entryTagsInput, entryPrivateNotes, reflectionAnswers]);

  // Load draft or new entry
  const openNewEntry = (initialDate = null, templateContent = '') => {
    setEditingEntryId(null);
    setEntryTitle('');
    setEntryContent(templateContent || '');
    setEntryDate(initialDate || activeDate || todayStr);
    setEntryTime(format(new Date(), 'HH:mm'));
    setEntryCategory('daily_journal');
    setEntryMood('productive');
    setEntryTagsInput('');
    setEntryFavorite(false);
    setEntryPinned(false);
    setEntryPrivateNotes('');
    setLinkedTasks([]);
    setLinkedWorkouts([]);
    setReflectionAnswers({});
    setAiSuggestion(null);
    setAutoSaveStatus('saved');
    setEditorOpen(true);
  };

  // Open existing entry for editing
  const openEditEntry = (entry) => {
    setEditingEntryId(entry.id);
    setEntryTitle(entry.title || '');
    setEntryContent(entry.content || '');
    setEntryDate(entry.date || todayStr);
    setEntryTime(entry.time || format(new Date(), 'HH:mm'));
    setEntryCategory(entry.categoryId || 'daily_journal');
    setEntryMood(typeof entry.mood === 'object' ? entry.mood.id : (entry.mood || 'productive'));
    setEntryTagsInput((entry.tags || []).join(', '));
    setEntryFavorite(Boolean(entry.favorite));
    setEntryPinned(Boolean(entry.pinned));
    setEntryPrivateNotes(entry.privateNotes || '');
    setLinkedTasks(entry.linkedRecords?.tasks || []);
    setLinkedWorkouts(entry.linkedRecords?.workouts || []);
    setReflectionAnswers(entry.reflectionAnswers || {});
    setAiSuggestion(null);
    setAutoSaveStatus('saved');
    setEditorOpen(true);
  };

  // Resume uncommitted draft
  const resumeDraft = () => {
    if (!diaryDraft) return;
    setEditingEntryId(diaryDraft.id === 'current_draft' ? null : diaryDraft.id);
    setEntryTitle(diaryDraft.title || '');
    setEntryContent(diaryDraft.content || '');
    setEntryDate(diaryDraft.date || todayStr);
    setEntryTime(diaryDraft.time || format(new Date(), 'HH:mm'));
    setEntryCategory(diaryDraft.categoryId || 'daily_journal');
    setEntryMood(diaryDraft.mood || 'productive');
    setEntryTagsInput(Array.isArray(diaryDraft.tags) ? diaryDraft.tags.join(', ') : '');
    setEntryFavorite(Boolean(diaryDraft.favorite));
    setEntryPinned(Boolean(diaryDraft.pinned));
    setEntryPrivateNotes(diaryDraft.privateNotes || '');
    setReflectionAnswers(diaryDraft.reflectionAnswers || {});
    setEditorOpen(true);
    toast.success('Recovered auto-saved draft', { icon: '📝' });
  };

  // Handle Save
  const handleSaveEntry = (isDraft = false) => {
    if (!entryTitle.trim() && !entryContent.trim()) {
      toast.error('Please enter a title or write some thoughts first');
      return;
    }

    const tags = entryTagsInput.split(',').map(t => t.trim().toLowerCase()).filter(Boolean);
    const selectedMoodObj = DIARY_MOODS.find(m => m.id === entryMood) || null;
    const catObj = diaryCategories.find(c => c.id === entryCategory);

    const payload = {
      title: entryTitle.trim() || 'Untitled Diary Entry',
      content: entryContent,
      date: entryDate,
      time: entryTime,
      categoryId: entryCategory,
      category: catObj?.name || 'Daily Journal',
      tags,
      mood: selectedMoodObj,
      favorite: entryFavorite,
      pinned: entryPinned,
      isDraft,
      privateNotes: entryPrivateNotes,
      reflectionAnswers,
      linkedRecords: {
        tasks: linkedTasks,
        workouts: linkedWorkouts
      }
    };

    if (editingEntryId) {
      updateDiaryEntry(editingEntryId, payload);
    } else {
      addDiaryEntry(payload);
    }

    clearDiaryDraft();
    setAutoSaveStatus('saved');
    setEditorOpen(false);
  };

  // Insert markdown shortcut
  const insertFormatting = (prefix, suffix = '') => {
    const textarea = editorTextareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = entryContent.substring(start, end);
    const replacement = prefix + (selected || 'text') + suffix;
    const newContent = entryContent.substring(0, start) + replacement + entryContent.substring(end);
    setEntryContent(newContent);
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + prefix.length, start + prefix.length + (selected || 'text').length);
    }, 10);
  };

  // AI Assistant trigger
  const handleRunAIAssistant = async (mode) => {
    setAiMode(mode);
    setAiLoading(true);
    setAiAssistantOpen(true);

    const res = await generateWritingAssistance({
      text: entryContent,
      title: entryTitle,
      mode
    });

    setAiLoading(false);
    if (res.success) {
      setAiSuggestion(res.suggestion);
    } else {
      toast.error(res.error || 'Failed to generate assistance');
    }
  };

  // Accept AI suggestion
  const acceptAISuggestion = () => {
    if (!aiSuggestion) return;
    if (aiMode === AI_ASSISTANT_MODES.GENERATE_TITLE) {
      const lines = aiSuggestion.split('\n').map(l => l.replace(/^\d+[\.\)]\s*/, '').trim()).filter(Boolean);
      if (lines[0]) setEntryTitle(lines[0]);
    } else if (aiMode === AI_ASSISTANT_MODES.EXPAND_DRAFT || aiMode === AI_ASSISTANT_MODES.IMPROVE_CLARITY || aiMode === AI_ASSISTANT_MODES.FIX_GRAMMAR || aiMode === AI_ASSISTANT_MODES.ORGANIZE_NOTES) {
      setEntryContent(aiSuggestion);
    } else {
      setEntryContent(prev => prev ? `${prev}\n\n${aiSuggestion}` : aiSuggestion);
    }
    setAiSuggestion(null);
    setAiAssistantOpen(false);
    toast.success('AI improvements applied', { icon: '✨' });
  };

  // Cross-module linking today's records
  const attachTodayTasks = () => {
    const list = tasks[entryDate] || [];
    const completed = list.filter(t => t.completed).map(t => ({ id: t.id, title: t.title, completed: true }));
    setLinkedTasks(completed);
    toast.success(`Attached ${completed.length} completed task(s)`, { icon: '🔗' });
  };

  const attachTodayWorkout = () => {
    const w = workouts[entryDate];
    if (w && w.completed) {
      setLinkedWorkouts([{ id: w.id || entryDate, name: w.name || 'Workout Session' }]);
      toast.success('Attached today\'s completed workout', { icon: '🏋️' });
    } else {
      toast('No completed workout logged for this date', { icon: 'ℹ️' });
    }
  };

  // Handle Export
  const handleExportMarkdown = (entry) => {
    const md = entry ? exportEntryToMarkdown(entry) : exportEntriesCollectionToMarkdown(filteredEntries);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = entry ? `diary-${entry.date}-${entry.title.replace(/\s+/g, '_')}.md` : `taskbar-os-diary-export-${format(new Date(), 'yyyy-MM-dd')}.md`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Diary exported to Markdown', { icon: '📥' });
  };

  // Category creation
  const handleCreateCategory = (e) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    addDiaryCategory({
      name: newCatName.trim(),
      color: newCatColor,
      description: newCatDesc.trim()
    });
    setNewCatName('');
    setNewCatDesc('');
  };

  return (
    <div className="page-content" style={{ display: 'flex', flexDirection: 'column', gap: 24, padding: '0 8px 48px 8px', maxWidth: 1280, margin: '0 auto', width: '100%' }}>
      
      {/* ── 1. HEADER HERO BAR ── */}
      <motion.div 
        className="card hero-card"
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          padding: '24px 28px',
          background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.16) 0%, rgba(168, 85, 247, 0.12) 50%, var(--bg-card) 100%)',
          border: '1px solid rgba(99, 102, 241, 0.3)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-md)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 20
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{
            width: 52, height: 52, borderRadius: 'var(--radius-md)',
            background: 'linear-gradient(135deg, var(--accent-primary) 0%, #a855f7 50%, #ec4899 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#ffffff', boxShadow: '0 8px 24px rgba(99, 102, 241, 0.45)'
          }}>
            <BookOpen size={26} strokeWidth={2.2} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: 24, fontWeight: 900, color: 'var(--text-primary)', margin: 0, letterSpacing: '-0.02em' }}>
                Diary OS
              </h1>
              <span className="badge" style={{
                background: 'rgba(99, 102, 241, 0.2)',
                color: 'var(--accent-primary)',
                border: '1px solid rgba(99, 102, 241, 0.4)',
                fontSize: 10.5,
                fontWeight: 800,
                padding: '3px 10px',
                borderRadius: 'var(--radius-full)',
                letterSpacing: '0.05em',
                textTransform: 'uppercase'
              }}>
                Personal Journal & Memory
              </span>
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '4px 0 0 0', fontWeight: 500 }}>
              Capture daily thoughts, reflect on progress, and preserve meaningful memories.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button 
            onClick={() => openNewEntry()}
            className="btn btn-primary"
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              padding: '10px 22px', borderRadius: 'var(--radius-md)',
              fontSize: 13.5, fontWeight: 700, cursor: 'pointer',
              boxShadow: '0 4px 16px rgba(99, 102, 241, 0.4)'
            }}
          >
            <Plus size={17} strokeWidth={2.5} />
            <span>Write Entry</span>
          </button>

          <button 
            onClick={() => handleExportMarkdown()}
            title="Export all published entries as Markdown"
            className="btn btn-secondary"
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              padding: '10px 18px', borderRadius: 'var(--radius-md)',
              fontSize: 13, fontWeight: 600, cursor: 'pointer'
            }}
          >
            <Download size={15} />
            <span>Export</span>
          </button>
        </div>
      </motion.div>

      {/* ── 2. STATS BANNER (4 CORE METRICS) ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
        {/* Streak */}
        <motion.div 
          className="stat-card" 
          whileHover={{ y: -3 }}
          style={{ border: '1px solid rgba(245, 158, 11, 0.3)', background: 'var(--bg-card)' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="stat-label" style={{ color: '#f59e0b' }}>Writing Streak</span>
            <div style={{
              width: 38, height: 38, borderRadius: 10,
              background: 'rgba(245, 158, 11, 0.15)',
              border: '1px solid rgba(245, 158, 11, 0.3)',
              color: '#f59e0b', display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <Flame size={20} />
            </div>
          </div>
          <div className="stat-value" style={{ marginTop: 8, color: 'var(--text-primary)' }}>
            {stats.streak} <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)' }}>days</span>
          </div>
          <div className="stat-sub">Consecutive writing days</div>
        </motion.div>

        {/* Total Entries */}
        <motion.div 
          className="stat-card" 
          whileHover={{ y: -3 }}
          style={{ border: '1px solid rgba(99, 102, 241, 0.3)', background: 'var(--bg-card)' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="stat-label" style={{ color: '#818cf8' }}>Total Entries</span>
            <div style={{
              width: 38, height: 38, borderRadius: 10,
              background: 'rgba(99, 102, 241, 0.15)',
              border: '1px solid rgba(99, 102, 241, 0.3)',
              color: '#818cf8', display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <FileText size={20} />
            </div>
          </div>
          <div className="stat-value" style={{ marginTop: 8, color: 'var(--text-primary)' }}>
            {stats.totalEntries}
          </div>
          <div className="stat-sub">Saved stories & records</div>
        </motion.div>

        {/* Words Written */}
        <motion.div 
          className="stat-card" 
          whileHover={{ y: -3 }}
          style={{ border: '1px solid rgba(16, 185, 129, 0.3)', background: 'var(--bg-card)' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="stat-label" style={{ color: '#10b981' }}>Words Written</span>
            <div style={{
              width: 38, height: 38, borderRadius: 10,
              background: 'rgba(16, 185, 129, 0.15)',
              border: '1px solid rgba(16, 185, 129, 0.3)',
              color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <Clock size={20} />
            </div>
          </div>
          <div className="stat-value" style={{ marginTop: 8, color: 'var(--text-primary)' }}>
            {stats.totalWords.toLocaleString()}
          </div>
          <div className="stat-sub">Across all daily journals</div>
        </motion.div>

        {/* Starred Memories */}
        <motion.div 
          className="stat-card" 
          whileHover={{ y: -3 }}
          style={{ border: '1px solid rgba(236, 72, 153, 0.3)', background: 'var(--bg-card)' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="stat-label" style={{ color: '#ec4899' }}>Starred Memories</span>
            <div style={{
              width: 38, height: 38, borderRadius: 10,
              background: 'rgba(236, 72, 153, 0.15)',
              border: '1px solid rgba(236, 72, 153, 0.3)',
              color: '#ec4899', display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <Heart size={20} />
            </div>
          </div>
          <div className="stat-value" style={{ marginTop: 8, color: 'var(--text-primary)' }}>
            {stats.favoriteCount}
          </div>
          <div className="stat-sub">Milestones & highlights</div>
        </motion.div>
      </div>

      {/* ── 3. MAIN NAVIGATION TABS ── */}
      <div style={{
        display: 'flex',
        background: 'var(--bg-surface)',
        padding: '6px',
        borderRadius: 'var(--radius-lg)',
        border: '1px solid var(--border-default)',
        gap: 6,
        overflowX: 'auto',
        width: 'fit-content',
        boxShadow: 'var(--shadow-sm)'
      }}>
        {[
          { id: 'dashboard', label: 'Dashboard', icon: BookOpen },
          { id: 'timeline', label: `Timeline (${diaryEntries.filter(e => !e.isDraft).length})`, icon: Layers },
          { id: 'calendar', label: 'Calendar View', icon: Calendar },
          { id: 'reflection', label: 'Daily Reflection', icon: Lightbulb },
          { id: 'stats', label: 'Writing Insights', icon: BarChart2 },
          { id: 'categories', label: 'Categories', icon: Tag }
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={isActive ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 8,
                padding: '8px 18px', borderRadius: 'var(--radius-md)',
                fontSize: 13, fontWeight: 700, cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.18s ease'
              }}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ── 4. TAB CONTENTS ── */}

      {/* TAB 1: DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Today's Prompt Banner */}
          <div style={{
            padding: '24px 28px',
            background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.15) 0%, rgba(236, 72, 153, 0.08) 50%, rgba(20, 21, 32, 0.95) 100%)',
            border: '1px solid rgba(99, 102, 241, 0.3)',
            borderRadius: 18,
            boxShadow: '0 8px 32px rgba(0, 0, 0, 0.25)',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 18
          }}>
            <div style={{ maxWidth: 720 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 800, color: '#818cf8', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 }}>
                <Sparkles size={15} />
                <span>Today's Prompt · {format(new Date(), 'EEEE, MMMM d, yyyy')}</span>
              </div>
              <h2 style={{ fontSize: 19, fontWeight: 900, color: '#f1f3f9', margin: '0 0 6px 0', lineHeight: 1.3 }}>
                {todayEntries.length > 0 
                  ? `You've recorded ${todayEntries.length} reflection(s) today. Keep the momentum going!` 
                  : 'What was the most meaningful highlight or realization of your day?'}
              </h2>
              <p style={{ fontSize: 13, color: '#9499b8', margin: 0, fontWeight: 500 }}>
                {todayEntries.length > 0
                  ? `Logged today: ${todayEntries.reduce((acc, e) => acc + (e.wordCount || 0), 0)} words across ${todayEntries.length} entry.`
                  : 'Take 2 minutes to write your thoughts, log an achievement, or capture a memory.'}
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button
                onClick={() => openNewEntry()}
                className="btn btn-primary"
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 8,
                  padding: '10px 20px', borderRadius: 'var(--radius-md)',
                  fontSize: 13.5, fontWeight: 700, cursor: 'pointer'
                }}
              >
                <Plus size={16} strokeWidth={2.5} />
                <span>Write for Today</span>
              </button>
              <button
                onClick={() => setActiveTab('reflection')}
                className="btn btn-secondary"
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 8,
                  padding: '10px 18px', borderRadius: 'var(--radius-md)',
                  fontSize: 13, fontWeight: 600, cursor: 'pointer'
                }}
              >
                <Lightbulb size={15} color="#f59e0b" />
                <span>Guided Reflection</span>
              </button>
            </div>
          </div>

          {/* Pinned Entries */}
          {pinnedEntries.length > 0 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 12 }}>
                <Pin size={16} color="var(--accent-primary)" />
                <span>Pinned Memories & Milestones</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
                {pinnedEntries.map(entry => (
                  <DiaryCard 
                    key={entry.id} 
                    entry={entry} 
                    onEdit={() => openEditEntry(entry)}
                    onDelete={() => deleteDiaryEntry(entry.id)}
                    onToggleFav={() => toggleFavoriteDiary(entry.id)}
                    onTogglePin={() => togglePinDiary(entry.id)}
                    onExport={() => handleExportMarkdown(entry)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Recent Entries */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 800, color: 'var(--text-primary)' }}>
                <Clock size={16} color="var(--accent-primary)" />
                <span>Recent Diary Entries</span>
              </div>
              <button
                onClick={() => setActiveTab('timeline')}
                className="btn btn-ghost btn-sm"
                style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent-primary)' }}
              >
                <span>View all ({diaryEntries.length})</span>
                <ArrowRight size={13} style={{ marginLeft: 4 }} />
              </button>
            </div>

            {diaryEntries.filter(e => !e.isDraft).length === 0 ? (
              <div className="card" style={{ padding: '48px 24px', textAlign: 'center', borderStyle: 'dashed' }}>
                <div style={{
                  width: 52, height: 52, borderRadius: '50%', background: 'rgba(99,102,241,0.15)',
                  color: 'var(--accent-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  margin: '0 auto 16px auto'
                }}>
                  <BookOpen size={24} />
                </div>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 6px 0' }}>Your Diary is ready for your story</h3>
                <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 auto 16px auto', maxWidth: 420 }}>
                  No thoughts or memories logged yet. Click "Write Entry" to record your experiences, reflections, or breakthroughs.
                </p>
                <button
                  onClick={() => openNewEntry()}
                  className="btn btn-primary btn-sm"
                  style={{ fontWeight: 700 }}
                >
                  Create First Entry
                </button>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
                {diaryEntries.filter(e => !e.isDraft).slice(0, 6).map(entry => (
                  <DiaryCard 
                    key={entry.id} 
                    entry={entry} 
                    onEdit={() => openEditEntry(entry)}
                    onDelete={() => deleteDiaryEntry(entry.id)}
                    onToggleFav={() => toggleFavoriteDiary(entry.id)}
                    onTogglePin={() => togglePinDiary(entry.id)}
                    onExport={() => handleExportMarkdown(entry)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: TIMELINE */}
      {activeTab === 'timeline' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Search and Filters Card */}
          <div className="card" style={{ padding: 16, background: 'var(--bg-card)' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: 1, minWidth: 240 }}>
                <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  placeholder="Search entries, keywords, thoughts, or reflections..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    width: '100%', padding: '9px 12px 9px 36px', background: 'var(--bg-base)',
                    border: '1px solid var(--border-default)', borderRadius: 'var(--radius-md)',
                    color: 'var(--text-primary)', fontSize: 13, outline: 'none'
                  }}
                />
              </div>

              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                style={{
                  padding: '9px 12px', background: 'var(--bg-base)', border: '1px solid var(--border-default)',
                  borderRadius: 'var(--radius-md)', color: 'var(--text-primary)', fontSize: 13, outline: 'none'
                }}
              >
                <option value="all">All Categories</option>
                {diaryCategories.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>

              <select
                value={selectedMood}
                onChange={(e) => setSelectedMood(e.target.value)}
                style={{
                  padding: '9px 12px', background: 'var(--bg-base)', border: '1px solid var(--border-default)',
                  borderRadius: 'var(--radius-md)', color: 'var(--text-primary)', fontSize: 13, outline: 'none'
                }}
              >
                <option value="all">All Moods</option>
                {DIARY_MOODS.map(m => (
                  <option key={m.id} value={m.id}>{m.emoji} {m.label}</option>
                ))}
              </select>
            </div>

            {/* Tags Bar */}
            {allTags.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>Tag filter:</span>
                <button
                  onClick={() => setSelectedTag('all')}
                  className={`btn btn-sm ${selectedTag === 'all' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ padding: '3px 10px', fontSize: 11 }}
                >
                  All
                </button>
                {allTags.map(t => (
                  <button
                    key={t}
                    onClick={() => setSelectedTag(t)}
                    className={`btn btn-sm ${selectedTag === t ? 'btn-primary' : 'btn-ghost'}`}
                    style={{ padding: '3px 10px', fontSize: 11 }}
                  >
                    #{t}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: 'var(--text-muted)', padding: '0 4px' }}>
            <span>Showing {filteredEntries.length} entry{filteredEntries.length === 1 ? '' : 's'}</span>
            {(searchQuery || selectedCategory !== 'all' || selectedTag !== 'all' || selectedMood !== 'all') && (
              <button
                onClick={() => { setSearchQuery(''); setSelectedCategory('all'); setSelectedTag('all'); setSelectedMood('all'); }}
                style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', cursor: 'pointer', fontWeight: 700 }}
              >
                Reset filters
              </button>
            )}
          </div>

          {/* Cards Grid */}
          {filteredEntries.length === 0 ? (
            <div className="card" style={{ padding: '48px 24px', textAlign: 'center', borderStyle: 'dashed' }}>
              <BookOpen size={32} color="var(--text-muted)" style={{ margin: '0 auto 12px auto' }} />
              <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>No matching entries found</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>Try clearing search terms or selecting another category filter.</div>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
              {filteredEntries.map(entry => (
                <DiaryCard 
                  key={entry.id} 
                  entry={entry} 
                  onEdit={() => openEditEntry(entry)}
                  onDelete={() => deleteDiaryEntry(entry.id)}
                  onToggleFav={() => toggleFavoriteDiary(entry.id)}
                  onTogglePin={() => togglePinDiary(entry.id)}
                  onExport={() => handleExportMarkdown(entry)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CALENDAR VIEW */}
      {activeTab === 'calendar' && (
        <div className="card" style={{ padding: 24, background: 'var(--bg-card)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <h2 style={{ fontSize: 18, fontWeight: 900, color: 'var(--text-primary)', margin: 0 }}>
              {format(calendarMonth, 'MMMM yyyy')}
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                onClick={() => setCalendarMonth(subMonths(calendarMonth, 1))}
                className="btn btn-ghost btn-icon btn-sm"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                onClick={() => setCalendarMonth(new Date())}
                className="btn btn-ghost btn-sm"
                style={{ fontWeight: 700, fontSize: 12 }}
              >
                Today
              </button>
              <button
                onClick={() => setCalendarMonth(addMonths(calendarMonth, 1))}
                className="btn btn-ghost btn-icon btn-sm"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          {/* Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 8 }}>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
              <div key={d} style={{ textAlign: 'center', fontSize: 11, fontWeight: 800, color: 'var(--text-muted)', padding: '6px 0' }}>
                {d}
              </div>
            ))}

            {(() => {
              const monthStart = startOfMonth(calendarMonth);
              const monthEnd = endOfMonth(monthStart);
              const startDate = startOfWeek(monthStart);
              const endDate = endOfWeek(monthEnd);
              const days = eachDayOfInterval({ start: startDate, end: endDate });

              return days.map(day => {
                const dStr = format(day, 'yyyy-MM-dd');
                const dayEntries = diaryEntries.filter(e => !e.isDraft && e.date === dStr);
                const isCurrentMonth = isSameMonth(day, calendarMonth);
                const isToday = isSameDay(day, new Date());

                return (
                  <div
                    key={dStr}
                    onClick={() => openNewEntry(dStr)}
                    style={{
                      minHeight: 80, padding: 8, borderRadius: 'var(--radius-md)',
                      background: isCurrentMonth ? 'var(--bg-base)' : 'rgba(0,0,0,0.15)',
                      border: isToday ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                      boxShadow: isToday ? '0 0 0 1px rgba(99,102,241,0.3)' : 'none',
                      opacity: isCurrentMonth ? 1 : 0.35,
                      cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'space-between'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 12, fontWeight: 800, color: isToday ? 'var(--accent-primary)' : 'var(--text-primary)' }}>
                        {format(day, 'd')}
                      </span>
                      {dayEntries.length > 0 && (
                        <span className="badge" style={{ background: 'rgba(99,102,241,0.2)', color: 'var(--accent-primary)', fontSize: 9, padding: '1px 6px' }}>
                          {dayEntries.length}
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginTop: 4 }}>
                      {dayEntries.slice(0, 2).map(e => (
                        <div
                          key={e.id}
                          onClick={(ev) => { ev.stopPropagation(); openEditEntry(e); }}
                          style={{
                            fontSize: 10, fontWeight: 700, padding: '2px 5px', borderRadius: 4,
                            background: 'var(--bg-card)', color: 'var(--text-secondary)',
                            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                          }}
                        >
                          {e.mood?.emoji || '•'} {e.title}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        </div>
      )}

      {/* TAB 4: DAILY REFLECTION PROTOCOL */}
      {activeTab === 'reflection' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 840, margin: '0 auto', width: '100%' }}>
          <div className="card" style={{ padding: 24, background: 'var(--bg-card)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 800, color: 'var(--accent-primary)', textTransform: 'uppercase', marginBottom: 6 }}>
              <Lightbulb size={15} color="#f59e0b" />
              <span>Evening Review & Mindful Protocol · {entryDate}</span>
            </div>
            <h2 style={{ fontSize: 18, fontWeight: 900, color: 'var(--text-primary)', margin: '0 0 6px 0' }}>Daily Reflection Inquiries</h2>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>
              Answer any questions you wish. Answers will be structured into your journal entry.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {diaryReflectionPrompts.map(prompt => (
              <div key={prompt.id} className="card" style={{ padding: 18, background: 'var(--bg-card)' }}>
                <label style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', display: 'block', marginBottom: 8 }}>
                  {prompt.question}
                </label>
                <textarea
                  rows={2}
                  placeholder={prompt.placeholder || 'Your reflection...'}
                  value={reflectionAnswers[prompt.question] || ''}
                  onChange={(e) => setReflectionAnswers({ ...reflectionAnswers, [prompt.question]: e.target.value })}
                  style={{
                    width: '100%', padding: '10px 14px', background: 'var(--bg-base)',
                    border: '1px solid var(--border-default)', borderRadius: 'var(--radius-md)',
                    color: 'var(--text-primary)', fontSize: 13, fontFamily: 'var(--font-sans)', outline: 'none', resize: 'vertical'
                  }}
                />
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
            <button
              onClick={() => {
                const compiled = Object.entries(reflectionAnswers)
                  .filter(([_, a]) => a && a.trim())
                  .map(([q, a]) => `### ${q}\n${a.trim()}`)
                  .join('\n\n');
                openNewEntry(entryDate, compiled);
              }}
              className="btn btn-primary"
              style={{ fontWeight: 700, padding: '10px 22px' }}
            >
              Transfer into Full Editor
            </button>
          </div>
        </div>
      )}

      {/* TAB 5: STATS & INSIGHTS */}
      {activeTab === 'stats' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 20 }}>
          <div className="card" style={{ padding: 24, background: 'var(--bg-card)' }}>
            <h3 style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 16px 0' }}>
              <Smile size={18} color="#f59e0b" />
              <span>Mood Distribution</span>
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {DIARY_MOODS.map(m => {
                const count = stats.moodCounts[m.id] || 0;
                const pct = stats.totalEntries > 0 ? Math.round((count / stats.totalEntries) * 100) : 0;
                return (
                  <div key={m.id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                      <span>{m.emoji} {m.label}</span>
                      <span>{count} entries ({pct}%)</span>
                    </div>
                    <div style={{ width: '100%', height: 6, borderRadius: 3, background: 'var(--bg-base)', overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: m.color, borderRadius: 3, transition: 'width 0.4s ease' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="card" style={{ padding: 24, background: 'var(--bg-card)' }}>
            <h3 style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 16px 0' }}>
              <Tag size={18} color="var(--accent-primary)" />
              <span>Category Breakdown</span>
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {diaryCategories.map(c => {
                const count = stats.categoryCounts[c.id] || 0;
                const pct = stats.totalEntries > 0 ? Math.round((count / stats.totalEntries) * 100) : 0;
                return (
                  <div key={c.id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                      <span>{c.name}</span>
                      <span>{count} ({pct}%)</span>
                    </div>
                    <div style={{ width: '100%', height: 6, borderRadius: 3, background: 'var(--bg-base)', overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: c.color, borderRadius: 3, transition: 'width 0.4s ease' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: CATEGORY MANAGER */}
      {activeTab === 'categories' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 840, margin: '0 auto', width: '100%' }}>
          <div className="card" style={{ padding: 24, background: 'var(--bg-card)' }}>
            <h3 style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 16px 0' }}>Create Custom Category</h3>
            <form onSubmit={handleCreateCategory} style={{ display: 'grid', gridTemplateColumns: '1fr 120px auto', gap: 12, alignItems: 'end' }}>
              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Category Name</label>
                <input
                  type="text"
                  placeholder="e.g. Creative Projects"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  style={{
                    width: '100%', padding: '9px 12px', background: 'var(--bg-base)',
                    border: '1px solid var(--border-default)', borderRadius: 'var(--radius-md)',
                    color: 'var(--text-primary)', fontSize: 13, outline: 'none'
                  }}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Color Badge</label>
                <input
                  type="color"
                  value={newCatColor}
                  onChange={(e) => setNewCatColor(e.target.value)}
                  style={{ width: '100%', height: 38, padding: 2, background: 'var(--bg-base)', border: '1px solid var(--border-default)', borderRadius: 'var(--radius-md)', cursor: 'pointer' }}
                />
              </div>

              <button type="submit" className="btn btn-primary" style={{ fontWeight: 700, height: 38 }}>
                Add Category
              </button>
            </form>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
            {diaryCategories.map(c => (
              <div key={c.id} className="card" style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-card)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 14, height: 14, borderRadius: '50%', backgroundColor: c.color }} />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{c.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{c.description || (c.isSystem ? 'System Category' : 'Custom Category')}</div>
                  </div>
                </div>

                {!c.isSystem && (
                  <button
                    onClick={() => deleteDiaryCategory(c.id)}
                    className="btn btn-ghost btn-sm btn-icon"
                    title="Delete category (entries will be safely moved to Daily Journal)"
                  >
                    <Trash2 size={15} color="var(--color-danger)" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =========================================================================
          5. FULL WRITING EDITOR MODAL / DISTRACTION-FREE VIEW
         ========================================================================= */}
      <AnimatePresence>
        {editorOpen && (
          <div style={{
            position: 'fixed', inset: 0, zIndex: 1000,
            background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(6px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: distractionFree ? 0 : 16
          }}>
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              style={{
                width: '100%',
                maxWidth: distractionFree ? '100%' : 920,
                height: distractionFree ? '100%' : '90vh',
                background: 'var(--bg-elevated)',
                border: distractionFree ? 'none' : '1px solid var(--border-strong)',
                borderRadius: distractionFree ? 0 : 'var(--radius-lg)',
                boxShadow: 'var(--shadow-xl)',
                display: 'flex', flexDirection: 'column', overflow: 'hidden'
              }}
            >
              {/* Modal Top Bar */}
              <div style={{
                padding: '14px 20px', background: 'var(--bg-card)', borderBottom: '1px solid var(--border-subtle)',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="badge" style={{ background: 'rgba(99,102,241,0.15)', color: 'var(--accent-primary)', fontSize: 11, fontWeight: 800 }}>
                    {editingEntryId ? 'EDITING ENTRY' : 'NEW DIARY ENTRY'}
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {autoSaveStatus === 'saving' && '⏳ Saving...'}
                    {autoSaveStatus === 'draft' && `Draft autosaved ${lastSavedTime || ''}`}
                    {autoSaveStatus === 'saved' && '✅ Saved'}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button
                    onClick={() => setEntryFavorite(!entryFavorite)}
                    className="btn btn-ghost btn-sm btn-icon"
                    title="Mark as Favorite"
                    style={{ color: entryFavorite ? '#f59e0b' : 'var(--text-muted)' }}
                  >
                    <Star size={16} fill={entryFavorite ? '#f59e0b' : 'none'} />
                  </button>

                  <button
                    onClick={() => setEntryPinned(!entryPinned)}
                    className="btn btn-ghost btn-sm btn-icon"
                    title="Pin to Top"
                    style={{ color: entryPinned ? 'var(--accent-primary)' : 'var(--text-muted)' }}
                  >
                    <Pin size={16} />
                  </button>

                  <button
                    onClick={() => setDistractionFree(!distractionFree)}
                    className="btn btn-ghost btn-sm btn-icon"
                    title={distractionFree ? 'Exit distraction-free mode' : 'Distraction-free mode'}
                  >
                    {distractionFree ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                  </button>

                  <button
                    onClick={() => setEditorOpen(false)}
                    className="btn btn-ghost btn-sm btn-icon"
                    title="Close"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* Editor Meta Bar */}
              <div style={{
                padding: '12px 20px', background: 'rgba(0,0,0,0.15)', borderBottom: '1px solid var(--border-subtle)',
                display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12
              }}>
                <div>
                  <label style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 2 }}>DATE</label>
                  <input
                    type="date"
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    style={{
                      width: '100%', padding: '6px 10px', background: 'var(--bg-base)', border: '1px solid var(--border-default)',
                      borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)', fontSize: 12, outline: 'none'
                    }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 2 }}>TIME</label>
                  <input
                    type="time"
                    value={entryTime}
                    onChange={(e) => setEntryTime(e.target.value)}
                    style={{
                      width: '100%', padding: '6px 10px', background: 'var(--bg-base)', border: '1px solid var(--border-default)',
                      borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)', fontSize: 12, outline: 'none'
                    }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 2 }}>CATEGORY</label>
                  <select
                    value={entryCategory}
                    onChange={(e) => setEntryCategory(e.target.value)}
                    style={{
                      width: '100%', padding: '6px 10px', background: 'var(--bg-base)', border: '1px solid var(--border-default)',
                      borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)', fontSize: 12, outline: 'none'
                    }}
                  >
                    {diaryCategories.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 2 }}>MOOD</label>
                  <select
                    value={entryMood}
                    onChange={(e) => setEntryMood(e.target.value)}
                    style={{
                      width: '100%', padding: '6px 10px', background: 'var(--bg-base)', border: '1px solid var(--border-default)',
                      borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)', fontSize: 12, outline: 'none'
                    }}
                  >
                    {DIARY_MOODS.map(m => (
                      <option key={m.id} value={m.id}>{m.emoji} {m.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Formatting Toolbar & AI Button */}
              <div style={{
                padding: '8px 20px', background: 'var(--bg-card)', borderBottom: '1px solid var(--border-subtle)',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, overflowX: 'auto'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <button onClick={() => insertFormatting('**', '**')} className="btn btn-ghost btn-sm" style={{ padding: '4px 8px', fontWeight: 900 }}>B</button>
                  <button onClick={() => insertFormatting('*', '*')} className="btn btn-ghost btn-sm" style={{ padding: '4px 8px', fontStyle: 'italic' }}>I</button>
                  <button onClick={() => insertFormatting('<u>', '</u>')} className="btn btn-ghost btn-sm" style={{ padding: '4px 8px', textDecoration: 'underline' }}>U</button>
                  <div style={{ width: 1, height: 16, background: 'var(--border-default)', margin: '0 4px' }} />
                  <button onClick={() => insertFormatting('# ')} className="btn btn-ghost btn-sm" style={{ padding: '4px 8px', fontWeight: 800 }}>H1</button>
                  <button onClick={() => insertFormatting('## ')} className="btn btn-ghost btn-sm" style={{ padding: '4px 8px', fontWeight: 800 }}>H2</button>
                  <div style={{ width: 1, height: 16, background: 'var(--border-default)', margin: '0 4px' }} />
                  <button onClick={() => insertFormatting('- ')} className="btn btn-ghost btn-sm" style={{ padding: '4px 8px' }}>• List</button>
                  <button onClick={() => insertFormatting('1. ')} className="btn btn-ghost btn-sm" style={{ padding: '4px 8px' }}>1. List</button>
                  <button onClick={() => insertFormatting('- [ ] ')} className="btn btn-ghost btn-sm" style={{ padding: '4px 8px' }}>☑ Task</button>
                  <button onClick={() => insertFormatting('> ')} className="btn btn-ghost btn-sm" style={{ padding: '4px 8px' }}>Quote</button>
                  <button onClick={() => insertFormatting('```\n', '\n```')} className="btn btn-ghost btn-sm" style={{ padding: '4px 8px' }}>Code</button>
                </div>

                <div style={{ position: 'relative' }}>
                  <button
                    onClick={() => setAiAssistantOpen(!aiAssistantOpen)}
                    className="btn btn-primary btn-sm"
                    style={{ fontWeight: 700, padding: '5px 12px' }}
                  >
                    <Sparkles size={14} />
                    <span>AI Assistant</span>
                  </button>

                  {/* AI Menu */}
                  {aiAssistantOpen && (
                    <div style={{
                      position: 'absolute', right: 0, top: '100%', marginTop: 8, width: 240,
                      background: 'var(--bg-elevated)', border: '1px solid var(--border-strong)',
                      borderRadius: 'var(--radius-md)', padding: 6, zIndex: 200, boxShadow: 'var(--shadow-xl)'
                    }}>
                      <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-muted)', padding: '4px 8px', textTransform: 'uppercase' }}>Improve Writing</div>
                      <button
                        onClick={() => handleRunAIAssistant(AI_ASSISTANT_MODES.IMPROVE_CLARITY)}
                        className="btn btn-ghost btn-sm"
                        style={{ width: '100%', justifyContent: 'flex-start', fontSize: 12, padding: '6px 8px' }}
                      >
                        <Sparkles size={14} color="var(--accent-primary)" />
                        <span>Improve Clarity & Flow</span>
                      </button>
                      <button
                        onClick={() => handleRunAIAssistant(AI_ASSISTANT_MODES.FIX_GRAMMAR)}
                        className="btn btn-ghost btn-sm"
                        style={{ width: '100%', justifyContent: 'flex-start', fontSize: 12, padding: '6px 8px' }}
                      >
                        <Check size={14} color="#10b981" />
                        <span>Fix Grammar & Typos</span>
                      </button>

                      <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-muted)', padding: '6px 8px 4px 8px', borderTop: '1px solid var(--border-subtle)', marginTop: 4, textTransform: 'uppercase' }}>Assist & Expand</div>
                      <button
                        onClick={() => handleRunAIAssistant(AI_ASSISTANT_MODES.EXPAND_DRAFT)}
                        className="btn btn-ghost btn-sm"
                        style={{ width: '100%', justifyContent: 'flex-start', fontSize: 12, padding: '6px 8px' }}
                      >
                        <ArrowRight size={14} color="#38bdf8" />
                        <span>Expand Draft Thoughts</span>
                      </button>
                      <button
                        onClick={() => handleRunAIAssistant(AI_ASSISTANT_MODES.GENERATE_TITLE)}
                        className="btn btn-ghost btn-sm"
                        style={{ width: '100%', justifyContent: 'flex-start', fontSize: 12, padding: '6px 8px' }}
                      >
                        <Lightbulb size={14} color="#f59e0b" />
                        <span>Suggest 3 Titles</span>
                      </button>
                      <button
                        onClick={() => handleRunAIAssistant(AI_ASSISTANT_MODES.SUMMARIZE)}
                        className="btn btn-ghost btn-sm"
                        style={{ width: '100%', justifyContent: 'flex-start', fontSize: 12, padding: '6px 8px' }}
                      >
                        <FileText size={14} color="#ec4899" />
                        <span>Summarize Entry</span>
                      </button>

                      <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-muted)', padding: '6px 8px 4px 8px', borderTop: '1px solid var(--border-subtle)', marginTop: 4, textTransform: 'uppercase' }}>Reflection</div>
                      <button
                        onClick={() => handleRunAIAssistant(AI_ASSISTANT_MODES.EXTRACT_ACHIEVEMENTS)}
                        className="btn btn-ghost btn-sm"
                        style={{ width: '100%', justifyContent: 'flex-start', fontSize: 12, padding: '6px 8px' }}
                      >
                        🏆 <span>Extract Wins</span>
                      </button>
                      <button
                        onClick={() => handleRunAIAssistant(AI_ASSISTANT_MODES.EXTRACT_LESSONS)}
                        className="btn btn-ghost btn-sm"
                        style={{ width: '100%', justifyContent: 'flex-start', fontSize: 12, padding: '6px 8px' }}
                      >
                        💡 <span>Extract Lessons</span>
                      </button>
                      <button
                        onClick={() => handleRunAIAssistant(AI_ASSISTANT_MODES.ACTION_ITEMS)}
                        className="btn btn-ghost btn-sm"
                        style={{ width: '100%', justifyContent: 'flex-start', fontSize: 12, padding: '6px 8px' }}
                      >
                        🎯 <span>Extract Action Items</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Editor Textarea Area */}
              <div style={{ flex: 1, padding: 24, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
                <input
                  type="text"
                  placeholder="Entry Title..."
                  value={entryTitle}
                  onChange={(e) => setEntryTitle(e.target.value)}
                  style={{
                    width: '100%', fontSize: 20, fontWeight: 900, background: 'transparent',
                    border: 'none', color: 'var(--text-primary)', outline: 'none'
                  }}
                />

                <textarea
                  ref={editorTextareaRef}
                  placeholder="Record your thoughts, experiences, ideas, or reflections here... (Markdown supported)"
                  value={entryContent}
                  onChange={(e) => setEntryContent(e.target.value)}
                  style={{
                    width: '100%', flex: 1, minHeight: 300, background: 'transparent',
                    border: 'none', color: 'var(--text-primary)', outline: 'none',
                    fontSize: 14, lineHeight: 1.7, fontFamily: 'var(--font-sans)', resize: 'none'
                  }}
                />

                {/* AI Suggestion Diff Box */}
                {aiSuggestion && (
                  <div style={{
                    padding: 16, borderRadius: 'var(--radius-md)', background: 'rgba(99,102,241,0.1)',
                    border: '1px solid rgba(99,102,241,0.3)', display: 'flex', flexDirection: 'column', gap: 10
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--accent-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Sparkles size={14} />
                        <span>AI Suggestion ({aiMode.replace(/_/g, ' ')})</span>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          onClick={acceptAISuggestion}
                          className="btn btn-primary btn-sm"
                          style={{ padding: '3px 10px', fontSize: 11, fontWeight: 700 }}
                        >
                          Accept Changes
                        </button>
                        <button
                          onClick={() => setAiSuggestion(null)}
                          className="btn btn-ghost btn-sm"
                          style={{ padding: '3px 10px', fontSize: 11 }}
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                    <div style={{
                      fontSize: 13, color: 'var(--text-primary)', whiteSpace: 'pre-wrap',
                      background: 'var(--bg-base)', padding: 12, borderRadius: 8, border: '1px solid var(--border-subtle)'
                    }}>
                      {aiSuggestion}
                    </div>
                  </div>
                )}

                {/* Cross-Module Quick Link Bar */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>Link today's activity:</span>
                  <button
                    onClick={attachTodayTasks}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: 11, padding: '4px 10px' }}
                  >
                    <CheckSquare size={13} color="#38bdf8" />
                    <span>Attach Completed Tasks ({linkedTasks.length})</span>
                  </button>
                  <button
                    onClick={attachTodayWorkout}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: 11, padding: '4px 10px' }}
                  >
                    <Dumbbell size={13} color="#10b981" />
                    <span>Attach Workout ({linkedWorkouts.length})</span>
                  </button>
                  <button
                    onClick={() => setShowPrivateNotes(!showPrivateNotes)}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: 11, padding: '4px 10px' }}
                  >
                    <Shield size={13} color="#8b5cf6" />
                    <span>{showPrivateNotes ? 'Hide Private Notes' : 'Private Notes'}</span>
                  </button>
                </div>

                {/* Private Notes */}
                {showPrivateNotes && (
                  <div style={{ padding: 12, background: 'rgba(139,92,246,0.06)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(139,92,246,0.2)' }}>
                    <label style={{ fontSize: 11, fontWeight: 800, color: '#8b5cf6', display: 'block', marginBottom: 4 }}>🔒 PRIVATE LOCAL NOTES</label>
                    <textarea
                      rows={2}
                      placeholder="Sensitive thoughts kept strictly local..."
                      value={entryPrivateNotes}
                      onChange={(e) => setEntryPrivateNotes(e.target.value)}
                      style={{
                        width: '100%', padding: '8px 10px', background: 'var(--bg-base)', border: '1px solid var(--border-default)',
                        borderRadius: 'var(--radius-sm)', color: 'var(--text-primary)', fontSize: 12, outline: 'none'
                      }}
                    />
                  </div>
                )}

                {/* Tags */}
                <div>
                  <label style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>TAGS (COMMA-SEPARATED)</label>
                  <input
                    type="text"
                    placeholder="e.g. breakthrough, gratitude, engineering, mindset"
                    value={entryTagsInput}
                    onChange={(e) => setEntryTagsInput(e.target.value)}
                    style={{
                      width: '100%', padding: '8px 12px', background: 'var(--bg-base)', border: '1px solid var(--border-default)',
                      borderRadius: 'var(--radius-md)', color: 'var(--text-primary)', fontSize: 12, outline: 'none'
                    }}
                  />
                </div>
              </div>

              {/* Editor Bottom Bar */}
              <div style={{
                padding: '12px 20px', background: 'var(--bg-card)', borderTop: '1px solid var(--border-subtle)',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12
              }}>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', gap: 16 }}>
                  <span>{textMetrics.wordCount} words</span>
                  <span>{textMetrics.charCount} chars</span>
                  <span>~{textMetrics.readingTimeMinutes} min read</span>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    onClick={() => handleSaveEntry(true)}
                    className="btn btn-ghost btn-sm"
                    style={{ fontWeight: 600 }}
                  >
                    Save Draft
                  </button>
                  <button
                    onClick={() => handleSaveEntry(false)}
                    className="btn btn-primary btn-sm"
                    style={{ fontWeight: 800, padding: '6px 18px' }}
                  >
                    Save Entry
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Clean & Styled Diary Entry Card
 */
function DiaryCard({ entry, onEdit, onDelete, onToggleFav, onTogglePin, onExport }) {
  return (
    <motion.div 
      className="card"
      whileHover={{ y: -4, borderColor: 'var(--border-strong)' }}
      style={{
        padding: '20px 22px',
        background: 'var(--bg-card)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-lg)',
        display: 'flex', flexDirection: 'column',
        justifyContent: 'space-between', gap: 14,
        position: 'relative',
        boxShadow: 'var(--shadow-sm)',
        transition: 'all 0.2s ease'
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="badge" style={{
            background: 'rgba(99, 102, 241, 0.15)',
            color: 'var(--accent-primary)',
            border: '1px solid rgba(99, 102, 241, 0.3)',
            fontSize: 10.5,
            fontWeight: 800,
            padding: '3px 10px',
            borderRadius: 'var(--radius-full)',
            letterSpacing: '0.04em'
          }}>
            {entry.category || 'Daily Journal'}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {entry.mood && (
              <span style={{ fontSize: 16 }} title={entry.mood.label || entry.mood}>
                {entry.mood.emoji || '⚡'}
              </span>
            )}
            <button
              onClick={onToggleFav}
              className="btn btn-ghost btn-icon btn-sm"
              style={{
                color: entry.favorite ? '#f59e0b' : 'var(--text-muted)',
                padding: 6
              }}
              title="Favorite"
            >
              <Star size={14} fill={entry.favorite ? '#f59e0b' : 'none'} />
            </button>
            <button
              onClick={onTogglePin}
              className="btn btn-ghost btn-icon btn-sm"
              style={{
                color: entry.pinned ? 'var(--accent-primary)' : 'var(--text-muted)',
                padding: 6
              }}
              title="Pin"
            >
              <Pin size={14} />
            </button>
          </div>
        </div>

        <h4 
          onClick={onEdit}
          style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)', margin: 0, cursor: 'pointer', lineHeight: 1.3 }}
        >
          {entry.title || 'Untitled Entry'}
        </h4>

        <p 
          onClick={onEdit}
          style={{
            fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6,
            cursor: 'pointer', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden'
          }}
        >
          {entry.content || 'No text content.'}
        </p>

        {entry.tags && entry.tags.length > 0 && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
            {entry.tags.slice(0, 3).map(t => (
              <span key={t} style={{
                fontSize: 11, fontWeight: 600, color: 'var(--accent-primary)',
                background: 'rgba(99, 102, 241, 0.1)', padding: '2px 8px', borderRadius: 6
              }}>#{t}</span>
            ))}
          </div>
        )}
      </div>

      <div style={{
        paddingTop: 12, borderTop: '1px solid var(--border-subtle)',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        fontSize: 11.5, color: 'var(--text-muted)'
      }}>
        <span style={{ fontWeight: 600 }}>{entry.date} · {entry.wordCount || 0} words</span>

        <div style={{ display: 'flex', gap: 4 }}>
          <button onClick={onExport} className="btn btn-ghost btn-icon btn-sm" style={{ padding: 5 }} title="Export Markdown">
            <Download size={14} />
          </button>
          <button onClick={onEdit} className="btn btn-ghost btn-icon btn-sm" style={{ padding: 5 }} title="Edit Entry">
            <Edit3 size={14} />
          </button>
          <button onClick={onDelete} className="btn btn-ghost btn-icon btn-sm" style={{ padding: 5, color: 'var(--color-danger)' }} title="Delete Entry">
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    </motion.div>
  );
}
