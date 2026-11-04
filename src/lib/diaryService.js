/**
 * TASKBAR OS — DIARY OS SERVICE
 * Core utility functions, statistics engines, reflection prompts, and export helpers.
 */

import { format, parseISO, differenceInDays, eachDayOfInterval, subDays, startOfMonth, endOfMonth } from 'date-fns';

export const DEFAULT_DIARY_CATEGORIES = [
  { id: 'daily_journal', name: 'Daily Journal', icon: 'BookOpen', color: '#3b82f6', isSystem: true, description: 'Everyday logs and life events' },
  { id: 'personal_thoughts', name: 'Personal Thoughts', icon: 'Brain', color: '#8b5cf6', isSystem: true, description: 'Inner voice, stream of consciousness, feelings' },
  { id: 'memories', name: 'Memories', icon: 'Heart', color: '#ec4899', isSystem: true, description: 'Cherished moments and milestone recollections' },
  { id: 'achievements', name: 'Achievements', icon: 'Trophy', color: '#eab308', isSystem: true, description: 'Wins, breakthroughs, goals reached' },
  { id: 'learning_journal', name: 'Learning Journal', icon: 'GraduationCap', color: '#06b6d4', isSystem: true, description: 'Knowledge gained, study notes, book lessons' },
  { id: 'project_journal', name: 'Project Journal', icon: 'FolderKanban', color: '#10b981', isSystem: true, description: 'Engineering, creative, and work project progress' },
  { id: 'ideas', name: 'Ideas & Visions', icon: 'Lightbulb', color: '#f59e0b', isSystem: true, description: 'Creative concepts and future blueprints' },
  { id: 'goals_reflections', name: 'Goals & Reflections', icon: 'Target', color: '#6366f1', isSystem: true, description: 'Long-term direction and self-evaluation' },
  { id: 'travel_journal', name: 'Travel Journal', icon: 'Compass', color: '#14b8a6', isSystem: true, description: 'Places explored and adventures had' },
  { id: 'important_events', name: 'Important Events', icon: 'Star', color: '#f43f5e', isSystem: true, description: 'Significant occasions and turning points' }
];

export const DIARY_MOODS = [
  { id: 'energized', label: 'Energized', emoji: '⚡', color: '#f59e0b', score: 5 },
  { id: 'happy', label: 'Happy', emoji: '😊', color: '#10b981', score: 5 },
  { id: 'calm', label: 'Calm & Peaceful', emoji: '🌿', color: '#06b6d4', score: 4 },
  { id: 'productive', label: 'Productive', emoji: '🎯', color: '#3b82f6', score: 4 },
  { id: 'reflective', label: 'Reflective', emoji: '🌙', color: '#8b5cf6', score: 3 },
  { id: 'anxious', label: 'Anxious / Stressed', emoji: '🌪️', color: '#f97316', score: 2 },
  { id: 'tired', label: 'Tired / Drained', emoji: '🔋', color: '#64748b', score: 2 },
  { id: 'down', label: 'Down / Difficult Day', emoji: '🌧️', color: '#ef4444', score: 1 }
];

export const DEFAULT_REFLECTION_PROMPTS = [
  { id: 'p1', question: 'What did I accomplish today?', placeholder: 'Key tasks completed, milestones reached, or momentum built...' },
  { id: 'p2', question: 'What did I learn today?', placeholder: 'A new technical concept, life insight, or realization...' },
  { id: 'p3', question: 'What was the most interesting part of my day?', placeholder: 'An engaging conversation, unexpected discovery, or highlight...' },
  { id: 'p4', question: 'What challenged me?', placeholder: 'An obstacle encountered and how I handled or responded to it...' },
  { id: 'p5', question: 'What am I grateful for?', placeholder: 'Small or big moments, people, health, opportunities...' },
  { id: 'p6', question: 'What would I like to improve tomorrow?', placeholder: 'One focused adjustment for tomorrow to operate better...' },
  { id: 'p7', question: 'What ideas came to mind today?', placeholder: 'Novel thoughts, future projects, or creative seeds...' }
];

/**
 * Calculates word count, character count and reading time.
 */
export function calculateTextMetrics(text = '') {
  const clean = (text || '').trim();
  if (!clean) {
    return { wordCount: 0, charCount: 0, readingTimeMinutes: 0 };
  }
  const words = clean.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const charCount = clean.length;
  const readingTimeMinutes = Math.max(1, Math.ceil(wordCount / 200));
  return { wordCount, charCount, readingTimeMinutes };
}

/**
 * Computes consecutive daily writing streak.
 */
export function calculateDiaryStreak(entries = []) {
  if (!Array.isArray(entries) || entries.length === 0) return 0;

  // Extract unique sorted entry dates (excluding future or draft entries)
  const validDates = Array.from(
    new Set(
      entries
        .filter(e => !e.isDraft && e.date)
        .map(e => e.date)
    )
  ).sort().reverse();

  if (validDates.length === 0) return 0;

  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const yesterdayStr = format(subDays(new Date(), 1), 'yyyy-MM-dd');

  // Streak is alive if user wrote today or yesterday
  const latestDate = validDates[0];
  if (latestDate !== todayStr && latestDate !== yesterdayStr) {
    return 0;
  }

  let streak = 0;
  let checkDate = latestDate === todayStr ? new Date() : subDays(new Date(), 1);

  for (let i = 0; i < validDates.length; i++) {
    const expectedStr = format(checkDate, 'yyyy-MM-dd');
    if (validDates.includes(expectedStr)) {
      streak++;
      checkDate = subDays(checkDate, 1);
    } else {
      break;
    }
  }

  return streak;
}

/**
 * Calculates comprehensive Diary OS statistics.
 */
export function calculateDiaryStats(entries = []) {
  const published = (entries || []).filter(e => !e.isDraft);
  const totalEntries = published.length;
  let totalWords = 0;
  const moodCounts = {};
  const categoryCounts = {};
  const tagCounts = {};
  const datesSet = new Set();

  published.forEach(e => {
    totalWords += (e.wordCount || calculateTextMetrics(e.content).wordCount);
    if (e.date) datesSet.add(e.date);

    if (e.mood) {
      const moodId = typeof e.mood === 'object' ? e.mood.id : e.mood;
      moodCounts[moodId] = (moodCounts[moodId] || 0) + 1;
    }

    const catId = e.categoryId || 'daily_journal';
    categoryCounts[catId] = (categoryCounts[catId] || 0) + 1;

    (e.tags || []).forEach(t => {
      const cleanTag = t.trim().toLowerCase();
      if (cleanTag) tagCounts[cleanTag] = (tagCounts[cleanTag] || 0) + 1;
    });
  });

  const avgWordsPerEntry = totalEntries > 0 ? Math.round(totalWords / totalEntries) : 0;
  const streak = calculateDiaryStreak(entries);
  const favoriteCount = published.filter(e => e.favorite).length;
  const pinnedCount = published.filter(e => e.pinned).length;
  const draftsCount = (entries || []).filter(e => e.isDraft).length;

  return {
    totalEntries,
    totalWords,
    avgWordsPerEntry,
    streak,
    uniqueDaysCount: datesSet.size,
    favoriteCount,
    pinnedCount,
    draftsCount,
    moodCounts,
    categoryCounts,
    tagCounts
  };
}

/**
 * Filter and search entries.
 */
export function queryDiaryEntries(entries = [], {
  query = '',
  categoryId = 'all',
  tag = 'all',
  mood = 'all',
  startDate = null,
  endDate = null,
  favoriteOnly = false,
  pinnedOnly = false,
  includeDrafts = false
} = {}) {
  let list = entries || [];

  if (!includeDrafts) {
    list = list.filter(e => !e.isDraft);
  }

  if (favoriteOnly) {
    list = list.filter(e => e.favorite);
  }

  if (pinnedOnly) {
    list = list.filter(e => e.pinned);
  }

  if (categoryId && categoryId !== 'all') {
    list = list.filter(e => e.categoryId === categoryId);
  }

  if (tag && tag !== 'all') {
    const cleanTag = tag.toLowerCase().trim();
    list = list.filter(e => (e.tags || []).some(t => t.toLowerCase() === cleanTag));
  }

  if (mood && mood !== 'all') {
    list = list.filter(e => {
      const mId = typeof e.mood === 'object' ? e.mood?.id : e.mood;
      return mId === mood;
    });
  }

  if (startDate) {
    list = list.filter(e => e.date >= startDate);
  }

  if (endDate) {
    list = list.filter(e => e.date <= endDate);
  }

  if (query && query.trim()) {
    const q = query.toLowerCase().trim();
    list = list.filter(e => {
      const titleMatch = (e.title || '').toLowerCase().includes(q);
      const contentMatch = (e.content || '').toLowerCase().includes(q);
      const notesMatch = (e.privateNotes || '').toLowerCase().includes(q);
      const tagMatch = (e.tags || []).some(t => t.toLowerCase().includes(q));
      const refMatch = e.reflectionAnswers && Object.values(e.reflectionAnswers).some(a => (a || '').toLowerCase().includes(q));
      return titleMatch || contentMatch || notesMatch || tagMatch || refMatch;
    });
  }

  // Sort pinned first, then newest date and time
  return list.sort((a, b) => {
    if (a.pinned !== b.pinned) return b.pinned ? 1 : -1;
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return (b.time || '').localeCompare(a.time || '');
  });
}

/**
 * Formats a diary entry into clean Markdown for export.
 */
export function exportEntryToMarkdown(entry) {
  if (!entry) return '';
  const lines = [
    `# ${entry.title || 'Untitled Diary Entry'}`,
    '',
    `**Date:** ${entry.date || 'Undated'} | **Time:** ${entry.time || 'Unspecified'}`,
    `**Category:** ${entry.category || entry.categoryId || 'General'}`,
    entry.mood ? `**Mood:** ${typeof entry.mood === 'object' ? `${entry.mood.emoji} ${entry.mood.label}` : entry.mood}` : '',
    entry.tags && entry.tags.length > 0 ? `**Tags:** ${entry.tags.map(t => `#${t}`).join(' ')}` : '',
    '',
    '---',
    '',
    entry.content || '',
    ''
  ];

  if (entry.reflectionAnswers && Object.keys(entry.reflectionAnswers).length > 0) {
    lines.push('## Daily Reflections', '');
    Object.entries(entry.reflectionAnswers).forEach(([q, a]) => {
      if (a && a.trim()) {
        lines.push(`> **${q}**`);
        lines.push(`> ${a}`);
        lines.push('');
      }
    });
  }

  if (entry.linkedRecords) {
    const lr = entry.linkedRecords;
    if (lr.tasks?.length || lr.workouts?.length || lr.projects?.length) {
      lines.push('## Linked TaskBar OS Records', '');
      if (lr.tasks?.length) lines.push(`- **Tasks:** ${lr.tasks.map(t => t.title).join(', ')}`);
      if (lr.workouts?.length) lines.push(`- **Workouts:** ${lr.workouts.map(w => w.name).join(', ')}`);
      if (lr.projects?.length) lines.push(`- **Projects:** ${lr.projects.map(p => p.title).join(', ')}`);
      lines.push('');
    }
  }

  if (entry.privateNotes && entry.privateNotes.trim()) {
    lines.push('## Private Notes', '');
    lines.push(entry.privateNotes);
    lines.push('');
  }

  return lines.filter(l => l !== undefined).join('\n');
}

/**
 * Exports multiple entries to a single formatted Markdown document.
 */
export function exportEntriesCollectionToMarkdown(entries = [], collectionTitle = 'TaskBar OS Diary Export') {
  const header = [
    `# ${collectionTitle}`,
    `*Exported on ${format(new Date(), 'yyyy-MM-dd HH:mm')} — Total Entries: ${entries.length}*`,
    '',
    '=================================================================',
    ''
  ].join('\n');

  const body = entries.map(exportEntryToMarkdown).join('\n\n=================================================================\n\n');
  return `${header}\n${body}`;
}

