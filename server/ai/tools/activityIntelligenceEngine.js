/**
 * TASKBAR OS — HISTORICAL ACTIVITY INTELLIGENCE ENGINE
 * Aggregates, correlates, and categorizes activity across all TaskBar OS modules and external calendars.
 * Strictly enforces truthfulness: distinguishes scheduled from verified completed activities.
 */

export function resolveDateRange(queryText = '', baseToday = null) {
  const todayStr = baseToday || new Date().toISOString().split('T')[0];
  const [currentYearStr, currentMonthStr, currentDayStr] = todayStr.split('-');
  const currentYear = parseInt(currentYearStr, 10);
  const q = (queryText || '').toLowerCase().trim();

  // 1. "Second half of October" / "late october"
  if (q.includes('second half of oct') || q.includes('late oct')) {
    const year = q.match(/\b(202\d)\b/) ? parseInt(q.match(/\b(202\d)\b/)[1], 10) : currentYear;
    return {
      startDate: `${year}-10-16`,
      endDate: `${year}-10-31`,
      label: `October 16–31, ${year}`,
      isHistorical: true
    };
  }

  // 2. "First half of October"
  if (q.includes('first half of oct') || q.includes('early oct')) {
    const year = q.match(/\b(202\d)\b/) ? parseInt(q.match(/\b(202\d)\b/)[1], 10) : currentYear;
    return {
      startDate: `${year}-10-01`,
      endDate: `${year}-10-15`,
      label: `October 1–15, ${year}`,
      isHistorical: true
    };
  }

  // 3. "October 2nd" / "Oct 2" / "October 2"
  const octMatch = q.match(/\b(october|oct)\s+(\d{1,2})(?:st|nd|rd|th)?\b/);
  if (octMatch) {
    const day = parseInt(octMatch[2], 10);
    const dayPadded = String(day).padStart(2, '0');
    const year = q.match(/\b(202\d)\b/) ? parseInt(q.match(/\b(202\d)\b/)[1], 10) : currentYear;
    return {
      startDate: `${year}-10-${dayPadded}`,
      endDate: `${year}-10-${dayPadded}`,
      label: `October ${day}, ${year}`,
      isSingleDay: true
    };
  }

  // 4. Specific dates like "YYYY-MM-DD"
  const isoMatch = q.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    return {
      startDate: isoMatch[1],
      endDate: isoMatch[1],
      label: isoMatch[1],
      isSingleDay: true
    };
  }

  // 5. "Yesterday"
  if (q.includes('yesterday')) {
    const baseTime = baseToday ? new Date(baseToday + 'T12:00:00Z').getTime() : Date.now();
    const d = new Date(baseTime - 86400000);
    const yStr = d.toISOString().split('T')[0];
    return {
      startDate: yStr,
      endDate: yStr,
      label: `Yesterday (${yStr})`,
      isSingleDay: true
    };
  }

  // 6. "Today"
  if (q.includes('today')) {
    return {
      startDate: todayStr,
      endDate: todayStr,
      label: `Today (${todayStr})`,
      isSingleDay: true
    };
  }

  // 7. "Last week"
  if (q.includes('last week') || q.includes('previous week')) {
    const end = new Date(Date.now() - 86400000);
    const start = new Date(Date.now() - (7 * 86400000));
    return {
      startDate: start.toISOString().split('T')[0],
      endDate: end.toISOString().split('T')[0],
      label: `Last 7 Days (${start.toISOString().split('T')[0]} to ${end.toISOString().split('T')[0]})`
    };
  }

  // 8. "Last month"
  if (q.includes('last month')) {
    let prevMonth = parseInt(currentMonthStr, 10) - 1;
    let prevYear = currentYear;
    if (prevMonth === 0) {
      prevMonth = 12;
      prevYear -= 1;
    }
    const prevMonthStr = String(prevMonth).padStart(2, '0');
    const lastDay = new Date(prevYear, prevMonth, 0).getDate();
    return {
      startDate: `${prevYear}-${prevMonthStr}-01`,
      endDate: `${prevYear}-${prevMonthStr}-${String(lastDay).padStart(2, '0')}`,
      label: `${prevYear}-${prevMonthStr}`
    };
  }

  // Default to today
  return {
    startDate: todayStr,
    endDate: todayStr,
    label: `Date: ${todayStr}`,
    isSingleDay: true
  };
}

/**
 * Builds the comprehensive activity intelligence report across all TaskBar OS data
 */
export function buildHistoricalActivityReport(context = {}, range = {}) {
  const startDate = range.startDate;
  const endDate = range.endDate || range.startDate;
  const label = range.label || `${startDate} to ${endDate}`;
  const todayStr = context.today || new Date().toISOString().split('T')[0];

  const checkedSources = [
    'Tasks & Missions',
    'Google Calendar Events',
    'Workout Sessions & Gym Logs',
    'Habit Check-ins & Streaks',
    'Focus & Pomodoro Blocks',
    'Diet & Nutrition Records',
    'Journal & Tactical Notes'
  ];

  const completed = [];
  const scheduled = [];
  const notCompleted = [];
  const unverified = [];

  let tasksCompletedCount = 0;
  let tasksPendingCount = 0;
  let workoutsRecordedCount = 0;
  let focusSecondsTotal = 0;
  let habitsCompletedCount = 0;
  let dietEntriesTotal = 0;

  // -------------------------------------------------------------
  // 1. SCAN TASKS
  // -------------------------------------------------------------
  const allTasks = context.tasks || {};
  Object.entries(allTasks).forEach(([dStr, list]) => {
    if (dStr >= startDate && dStr <= endDate && Array.isArray(list)) {
      list.forEach(task => {
        if (task.completed) {
          tasksCompletedCount++;
          completed.push({
            date: dStr,
            module: 'Tasks',
            title: task.title,
            details: `Priority: ${task.priority || 'Medium'} | Category: ${task.category || 'General'}`,
            completedAt: task.completedAt || dStr
          });
        } else {
          tasksPendingCount++;
          notCompleted.push({
            date: dStr,
            module: 'Tasks',
            title: task.title,
            details: `Unfinished | Priority: ${task.priority || 'Medium'} | Due: ${task.dueTime || 'End of day'}`,
            isOverdue: dStr < todayStr
          });
        }
      });
    }
  });

  // -------------------------------------------------------------
  // 2. SCAN WORKOUTS
  // -------------------------------------------------------------
  const allWorkouts = context.workouts || {};
  Object.entries(allWorkouts).forEach(([dStr, workout]) => {
    if (dStr >= startDate && dStr <= endDate && workout && workout.completed) {
      workoutsRecordedCount++;
      let sessionVolume = 0;
      let completedSets = 0;
      (workout.exercises || []).forEach(ex => {
        (ex.sets || []).forEach(s => {
          if (s.completed) {
            completedSets++;
            sessionVolume += (parseFloat(s.weight) || 0) * (parseFloat(s.reps) || 0);
          }
        });
      });

      completed.push({
        date: dStr,
        module: 'Gym & Workouts',
        title: workout.name || 'Workout Session',
        details: `${(workout.exercises || []).length} exercises | ${completedSets} completed sets | ${Math.round(sessionVolume).toLocaleString()} kg moved`,
        completedAt: dStr
      });
    }
  });

  // -------------------------------------------------------------
  // 3. SCAN HABIT LOGS
  // -------------------------------------------------------------
  const habits = context.habits || [];
  const habitLogs = context.habitLogs || {};
  Object.entries(habitLogs).forEach(([dStr, dateLogs]) => {
    if (dStr >= startDate && dStr <= endDate && typeof dateLogs === 'object' && dateLogs !== null) {
      Object.entries(dateLogs).forEach(([habitId, isDone]) => {
        if (isDone) {
          habitsCompletedCount++;
          const habitObj = habits.find(h => h.id === habitId);
          completed.push({
            date: dStr,
            module: 'Habits',
            title: habitObj?.title || `Habit check-in (${habitId})`,
            details: `Category: ${habitObj?.category || 'Daily Protocol'}`,
            completedAt: dStr
          });
        }
      });
    }
  });

  // -------------------------------------------------------------
  // 4. SCAN FOCUS SESSIONS
  // -------------------------------------------------------------
  const focusSessions = context.focusSessions || [];
  focusSessions.forEach(session => {
    const sessionDate = session.date || (session.timestamp ? session.timestamp.split('T')[0] : '');
    if (sessionDate >= startDate && sessionDate <= endDate) {
      const dur = session.duration || session.minutes || 25;
      focusSecondsTotal += (dur * 60);
      completed.push({
        date: sessionDate,
        module: 'Focus & Pomodoro',
        title: session.taskTitle || session.tag || 'Deep Work Session',
        details: `${dur} minutes distraction-free focus`,
        completedAt: sessionDate
      });
    }
  });

  // -------------------------------------------------------------
  // 5. SCAN DIET ENTRIES
  // -------------------------------------------------------------
  const dietEntries = context.dietEntries || {};
  Object.entries(dietEntries).forEach(([dStr, entries]) => {
    if (dStr >= startDate && dStr <= endDate && Array.isArray(entries) && entries.length > 0) {
      dietEntriesTotal += entries.length;
      let dayKcal = 0;
      let dayProt = 0;
      entries.forEach(e => {
        dayKcal += (e.calculatedNutrients?.calories ?? e.calories ?? 0);
        dayProt += (e.calculatedNutrients?.protein ?? e.protein ?? 0);
      });
      completed.push({
        date: dStr,
        module: 'Diet & Nutrition',
        title: `${entries.length} logged food item(s)`,
        details: `${Math.round(dayKcal)} kcal · ${Math.round(dayProt * 10) / 10}g Protein`,
        completedAt: dStr
      });
    }
  });

  // -------------------------------------------------------------
  // 6. SCAN QUICK NOTES & JOURNAL
  // -------------------------------------------------------------
  const notes = context.notes || context.quickNotes || [];
  notes.forEach(n => {
    const noteDate = n.date || (n.createdAt ? n.createdAt.split('T')[0] : '');
    if (noteDate >= startDate && noteDate <= endDate) {
      completed.push({
        date: noteDate,
        module: 'Journal & Notes',
        title: n.title || (n.text ? n.text.slice(0, 40) + '...' : 'Quick Note'),
        details: n.category ? `Category: ${n.category}` : 'Operational log',
        completedAt: noteDate
      });
    }
  });

  // -------------------------------------------------------------
  // 7. SCAN CALENDAR EVENTS & CORRELATE WITH VERIFIED DATA
  // -------------------------------------------------------------
  const calendarEvents = context.calendarEvents || [];
  calendarEvents.forEach(evt => {
    const evtDate = evt.startDate || (evt.start ? evt.start.split('T')[0] : '');
    if (evtDate >= startDate && evtDate <= endDate) {
      // Check if cancelled
      if (evt.status === 'cancelled') {
        notCompleted.push({
          date: evtDate,
          module: 'Calendar (Cancelled)',
          title: evt.summary || 'Cancelled Event',
          details: `Scheduled ${evt.start || ''} — Explicitly cancelled`
        });
        return;
      }

      // Check if in future
      if (evtDate > todayStr) {
        scheduled.push({
          date: evtDate,
          module: 'Calendar (Scheduled)',
          title: evt.summary || 'Scheduled Calendar Event',
          details: `Planned for ${evt.start || evtDate} (${evt.location || 'Google Calendar'})`
        });
        return;
      }

      // Past event: cross-reference with completed tasks/workouts
      const lowerSummary = (evt.summary || '').toLowerCase();
      const hasMatchingCompletion = completed.some(c => 
        c.date === evtDate && 
        (lowerSummary.includes(c.title.toLowerCase()) || c.title.toLowerCase().includes(lowerSummary))
      );

      if (hasMatchingCompletion) {
        // Correlated with verified record
        // Do not duplicate in completed, but annotate
      } else {
        // Unverified past event
        unverified.push({
          date: evtDate,
          module: 'Calendar (Past Unverified)',
          title: evt.summary || 'Past Scheduled Event',
          details: `Scheduled ${evt.start || evtDate} | No corresponding completed task or workout log recorded in TaskBar OS`
        });
      }
    }
  });

  // Sort chronological
  completed.sort((a, b) => a.date.localeCompare(b.date));
  scheduled.sort((a, b) => a.date.localeCompare(b.date));
  notCompleted.sort((a, b) => a.date.localeCompare(b.date));
  unverified.sort((a, b) => a.date.localeCompare(b.date));

  // Build Markdown formatted report matching the exact format required
  const focusMinutesTotal = Math.round(focusSecondsTotal / 60);
  const mdLines = [];

  mdLines.push(`### 📊 Your ${label} Activity Report`);
  mdLines.push('');

  // 1. Completed
  mdLines.push('#### ✅ Completed');
  if (completed.length === 0) {
    mdLines.push('- *No verified completions recorded during this period.*');
  } else {
    completed.forEach(item => {
      mdLines.push(`- **[${item.date}] [${item.module}]** ${item.title} — *${item.details}*`);
    });
  }
  mdLines.push('');

  // 2. Scheduled
  mdLines.push('#### 🗓️ Scheduled');
  if (scheduled.length === 0) {
    mdLines.push('- *No future scheduled activities in this range.*');
  } else {
    scheduled.forEach(item => {
      mdLines.push(`- **[${item.date}]** ${item.title} — *${item.details}*`);
    });
  }
  mdLines.push('');

  // 3. Not completed
  mdLines.push('#### ⏳ Not Completed');
  if (notCompleted.length === 0) {
    mdLines.push('- *No missed or overdue items recorded.*');
  } else {
    notCompleted.forEach(item => {
      mdLines.push(`- **[${item.date}] [${item.module}]** ${item.title} — *${item.details}*`);
    });
  }
  mdLines.push('');

  // 4. Unverified
  mdLines.push('#### ⚠️ Unverified');
  if (unverified.length === 0) {
    mdLines.push('- *No unverified past calendar events.*');
  } else {
    unverified.forEach(item => {
      mdLines.push(`- **[${item.date}]** ${item.title} — *${item.details}*`);
    });
  }
  mdLines.push('');

  // 5. Statistics
  mdLines.push('#### 📈 Verified Statistics');
  mdLines.push(`- **Tasks Completed:** ${tasksCompletedCount}`);
  mdLines.push(`- **Workouts Recorded:** ${workoutsRecordedCount}`);
  mdLines.push(`- **Focus Time Recorded:** ${focusMinutesTotal} minutes (~${(focusMinutesTotal / 60).toFixed(1)} hrs)`);
  mdLines.push(`- **Habit Check-ins:** ${habitsCompletedCount}`);
  mdLines.push(`- **Diet Entries Logged:** ${dietEntriesTotal}`);
  mdLines.push(`- **Pending / Incomplete Tasks:** ${tasksPendingCount}`);
  mdLines.push(`- **Unverified Past Events:** ${unverified.length}`);
  mdLines.push('');
  mdLines.push(`*Checked Sources: ${checkedSources.join(', ')}*`);

  return {
    dateRange: { startDate, endDate, label },
    completed,
    scheduled,
    notCompleted,
    unverified,
    statistics: {
      tasksCompleted: tasksCompletedCount,
      tasksPending: tasksPendingCount,
      workoutsRecorded: workoutsRecordedCount,
      focusMinutes: focusMinutesTotal,
      habitsCompleted: habitsCompletedCount,
      dietEntries: dietEntriesTotal,
      unverifiedPastEvents: unverified.length
    },
    checkedSources,
    markdownReport: mdLines.join('\n')
  };
}

