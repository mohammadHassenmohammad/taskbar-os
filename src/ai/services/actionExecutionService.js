import { useStore, today } from '../../store/useStore.js';
import { format, addDays, subDays, nextDay, parseISO } from 'date-fns';
import toast from 'react-hot-toast';
import { calendarClientService } from '../../services/calendarService.js';
import { calculateEntryNutrients, parseNaturalFoodDescription, matchFoodItem, calculateRecipeNutrients } from '../../lib/nutritionEngine.js';

/**
 * JARVIS Autonomous Action & Execution Engine
 * Provides authoritative execution across all TaskBar OS modules.
 * Connects directly to Zustand store actions, preserving XP rules,
 * validation, and state reactivity.
 */

// Action Risk Levels
export const ACTION_RISK = {
  LOW: 'low',                   // Safe: Auto-executable or 1-click execution
  CONSEQUENTIAL: 'consequential' // Destructive: Requires explicit confirmation
};

/**
 * Resolves natural language date references to 'yyyy-MM-dd' ISO string
 */
export function resolveNaturalDate(dateInput) {
  if (!dateInput) return today();
  const lower = String(dateInput).trim().toLowerCase();

  const now = new Date();
  if (lower === 'today' || lower === 'now') return format(now, 'yyyy-MM-dd');
  if (lower === 'tomorrow') return format(addDays(now, 1), 'yyyy-MM-dd');
  if (lower === 'yesterday') return format(subDays(now, 1), 'yyyy-MM-dd');

  // Days of week (e.g. 'friday', 'next monday')
  const daysMap = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
  for (const [dayName, dayNum] of Object.entries(daysMap)) {
    if (lower.includes(dayName)) {
      const target = nextDay(now, dayNum);
      return format(target, 'yyyy-MM-dd');
    }
  }

  // Attempt ISO parse
  try {
    const parsed = parseISO(dateInput);
    if (!isNaN(parsed.getTime())) {
      return format(parsed, 'yyyy-MM-dd');
    }
  } catch {}

  return today();
}

/**
 * Normalizes text by removing non-alphanumeric characters and lowercase
 */
const normStr = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Fuzzy matches a task in the store by informal title or ID
 */
export function findTaskInStore(query = '', preferredDate = null) {
  const store = useStore.getState();
  const allTasks = store.tasks || {};
  const q = String(query).trim().toLowerCase();
  const qNorm = normStr(query);

  const exactMatches = [];
  const partialMatches = [];

  // Search across dates (checking preferredDate first)
  const dates = Object.keys(allTasks);
  if (preferredDate && dates.includes(preferredDate)) {
    dates.sort((a, b) => (a === preferredDate ? -1 : b === preferredDate ? 1 : 0));
  }

  dates.forEach(dStr => {
    const list = allTasks[dStr] || [];
    list.forEach(t => {
      const titleLower = (t.title || '').toLowerCase();
      const tNorm = normStr(t.title);

      const isExact = t.id === q || titleLower === q || (qNorm.length > 0 && tNorm === qNorm);
      if (isExact) {
        exactMatches.push({ task: t, date: dStr, exact: true });
      } else {
        const isPartial = titleLower.includes(q) || 
          (qNorm.length >= 3 && tNorm.includes(qNorm)) || 
          (qNorm.length >= 3 && qNorm.includes(tNorm)) ||
          (t.description && t.description.toLowerCase().includes(q));
        if (isPartial) {
          partialMatches.push({ task: t, date: dStr, exact: false });
        }
      }
    });
  });

  const candidates = [...exactMatches, ...partialMatches];

  if (candidates.length === 0) return { found: false, task: null };
  if (candidates.length === 1 || candidates[0].exact) {
    return { found: true, task: candidates[0].task, date: candidates[0].date, ambiguous: false };
  }

  return {
    found: true,
    task: candidates[0].task,
    date: candidates[0].date,
    ambiguous: true,
    candidates: candidates.slice(0, 4).map(c => ({ id: c.task.id, title: c.task.title, date: c.date }))
  };
}

/**
 * Fuzzy matches a habit in store by name
 */
export function findHabitInStore(query = '') {
  const store = useStore.getState();
  const habits = store.habits || [];
  const q = String(query).trim().toLowerCase();
  const qNorm = normStr(query);

  const match = habits.find(h => 
    h.id === q || 
    (h.name && h.name.toLowerCase() === q) || 
    (h.title && h.title.toLowerCase() === q) ||
    (h.name && normStr(h.name) === qNorm)
  ) || habits.find(h => 
    (h.name && h.name.toLowerCase().includes(q)) || 
    (h.title && h.title.toLowerCase().includes(q)) ||
    (qNorm.length >= 3 && normStr(h.name).includes(qNorm))
  );

  return match || null;
}

/**
 * Fuzzy matches a routine in store by title
 */
export function findRoutineInStore(query = '') {
  const store = useStore.getState();
  const routines = store.routines || [];
  const q = String(query).trim().toLowerCase();
  const qNorm = normStr(query);

  const match = routines.find(r => 
    r.id === q || 
    (r.title && r.title.toLowerCase() === q) ||
    (r.title && normStr(r.title) === qNorm)
  ) || routines.find(r => 
    (r.title && r.title.toLowerCase().includes(q)) ||
    (qNorm.length >= 3 && normStr(r.title).includes(qNorm))
  );

  return match || null;
}

/**
 * Core Autonomous Action Executor
 */
export class ActionExecutionService {
  /**
   * Evaluates and executes an action request through the authoritative Zustand store
   */
  static async executeAction(actionType, payload = {}, options = {}) {
    const store = useStore.getState();
    const targetDate = resolveNaturalDate(payload.date || options.date);

    try {
      switch (actionType) {
        // ==========================================
        // 1. TASKS OPERATIONS
        // ==========================================
        case 'create_task': {
          const title = payload.title || payload.taskTitle || 'New Mission';
          const priority = payload.priority || 'Medium';
          const category = payload.category || 'Work';
          const dueTime = payload.dueTime || '';

          store.addTask({
            title,
            priority,
            category,
            dueTime,
            completed: false
          }, targetDate);

          toast.success(`Task created for ${targetDate}: "${title}"`);
          return {
            success: true,
            action: actionType,
            message: `Created task "${title}" scheduled for ${targetDate} with ${priority} priority.`,
            targetDate
          };
        }

        case 'complete_task': {
          const query = payload.title || payload.id || payload.taskTitle;
          const search = findTaskInStore(query, targetDate);

          if (!search.found) {
            throw new Error(`Could not locate task matching "${query}".`);
          }

          if (search.ambiguous && !payload.id && !options.confirmed) {
            return {
              success: false,
              requiresClarification: true,
              message: `Multiple tasks matched "${query}". Which one did you mean?`,
              candidates: search.candidates
            };
          }

          if (!search.task.completed) {
            store.toggleTaskComplete(search.task.id, search.date);
            toast.success(`Mission completed: "${search.task.title}"`);
          }

          return {
            success: true,
            action: actionType,
            message: `Marked "${search.task.title}" as completed (+XP awarded).`,
            taskId: search.task.id
          };
        }

        case 'uncomplete_task': {
          const query = payload.title || payload.id;
          const search = findTaskInStore(query, targetDate);
          if (!search.found) throw new Error(`Could not find task matching "${query}".`);

          if (search.task.completed) {
            store.toggleTaskComplete(search.task.id, search.date);
            toast.success(`Task reopened: "${search.task.title}"`);
          }
          return { success: true, message: `Reopened task "${search.task.title}".` };
        }

        case 'update_task': {
          const query = payload.targetTitle || payload.title || payload.id;
          const search = findTaskInStore(query, targetDate);
          if (!search.found) throw new Error(`Could not find task matching "${query}".`);

          const updates = {};
          if (payload.newTitle) updates.title = payload.newTitle;
          if (payload.priority) updates.priority = payload.priority;
          if (payload.category) updates.category = payload.category;
          if (payload.dueTime) updates.dueTime = payload.dueTime;

          store.updateTask(search.task.id, search.date, updates);
          toast.success(`Updated task "${search.task.title}"`);
          return { success: true, message: `Updated fields for "${search.task.title}".` };
        }

        case 'reschedule_task':
        case 'move_task': {
          const query = payload.title || payload.id;
          const search = findTaskInStore(query, targetDate);
          if (!search.found) throw new Error(`Could not find task matching "${query}".`);

          const toDate = resolveNaturalDate(payload.toDate || payload.newDate);
          store.postponeTask(search.task.id, search.date, toDate);
          toast.success(`Rescheduled to ${toDate}: "${search.task.title}"`);
          return { success: true, message: `Moved "${search.task.title}" from ${search.date} to ${toDate}.` };
        }

        case 'delete_task': {
          const query = payload.title || payload.id;
          const search = findTaskInStore(query, targetDate);
          const routineMatch = findRoutineInStore(query);

          // If no task found, but a routine with this name exists, delete the routine
          if (!search.found && routineMatch) {
            store.deleteRoutine(routineMatch.id);
            toast.success(`Deleted routine: "${routineMatch.title}"`);
            return {
              success: true,
              action: actionType,
              message: `Deleted routine protocol "${routineMatch.title}" and cleared future occurrences.`
            };
          }

          if (!search.found) throw new Error(`Could not find task matching "${query}".`);

          // 1. Delete the primary matched task
          store.deleteTask(search.task.id, search.date);

          // 2. Clear any duplicate task instances on that date so none remain visible
          if (!payload.id && store.tasks[search.date]) {
            const qNorm = normStr(query);
            const duplicates = store.tasks[search.date].filter(t => 
              t.id !== search.task.id && (
                t.title?.toLowerCase() === search.task.title.toLowerCase() ||
                normStr(t.title) === qNorm
              )
            );
            duplicates.forEach(dup => {
              store.deleteTask(dup.id, search.date);
            });
          }

          // 3. If also requested or if the user asked to delete routine, remove the routine protocol
          if (payload.deleteRoutine && search.task.isRoutine && search.task.routineId) {
            store.deleteRoutine(search.task.routineId);
          }

          toast.success(`Task deleted: "${search.task.title}"`);
          return { success: true, message: `Deleted task "${search.task.title}".` };
        }

        // ==========================================
        // 2. HABITS OPERATIONS
        // ==========================================
        case 'create_habit': {
          const name = payload.name || payload.title || 'New Habit';
          store.addHabit({
            name,
            icon: payload.icon || '🌟',
            category: payload.category || 'General',
            target: payload.target || 1,
            unit: payload.unit || 'times',
            frequency: payload.frequency || 'daily',
            scheduledDays: payload.scheduledDays || [0, 1, 2, 3, 4, 5, 6]
          });
          toast.success(`Habit created: "${name}"`);
          return { success: true, message: `Created habit protocol "${name}".` };
        }

        case 'log_habit': {
          const query = payload.name || payload.title || payload.habitId;
          const habit = findHabitInStore(query);
          if (!habit) throw new Error(`Could not find habit matching "${query}".`);

          store.logHabit(habit.id, targetDate, true);
          toast.success(`Habit logged: "${habit.name || habit.title}"`);
          return { success: true, message: `Logged habit "${habit.name || habit.title}" for ${targetDate}.` };
        }

        case 'delete_habit': {
          const query = payload.name || payload.id;
          const habit = findHabitInStore(query);
          if (!habit) throw new Error(`Could not find habit matching "${query}".`);

          store.deleteHabit(habit.id);
          toast.success(`Habit deleted`);
          return { success: true, message: `Deleted habit "${habit.name || habit.title}".` };
        }

        // ==========================================
        // 3. ROUTINES OPERATIONS
        // ==========================================
        case 'create_routine': {
          const title = payload.title || 'New Routine';
          const category = payload.category || 'General';
          const priority = payload.priority || 'Medium';
          const dueTime = payload.dueTime || payload.time || '08:00 AM';
          const days = payload.days || [0, 1, 2, 3, 4, 5, 6];

          store.addRoutine({
            title,
            description: payload.description || '',
            priority,
            category,
            dueTime,
            days
          });
          toast.success(`Routine created: "${title}"`);
          return { 
            success: true, 
            message: `Added routine protocol "${title}" (${category}, ${priority} priority, ${dueTime}).` 
          };
        }

        case 'apply_routine': {
          store.applyRoutinesToDate(targetDate);
          toast.success(`Applied routine protocols for ${targetDate}`);
          return { success: true, message: `Generated daily tasks for all active routines for ${targetDate}.` };
        }

        case 'delete_routine': {
          const query = payload.title || payload.id;
          const routine = findRoutineInStore(query);
          if (!routine) throw new Error(`Could not find routine matching "${query}".`);

          store.deleteRoutine(routine.id);
          toast.success(`Routine deleted: "${routine.title}"`);
          return { success: true, message: `Deleted routine protocol "${routine.title}".` };
        }

        // ==========================================
        // 4. FOCUS & POMODORO OPERATIONS
        // ==========================================
        case 'start_focus': {
          const duration = parseInt(payload.duration || payload.minutes || 25, 10);
          store.startPomodoro('focus', duration, payload.linkedTaskId || null);
          store.setPage('focus');
          toast.success(`Focus session (${duration}m) initiated`);
          return { success: true, message: `Started a ${duration}-minute deep focus block.` };
        }

        case 'stop_focus': {
          store.resetPomodoro();
          toast.success('Focus session ended');
          return { success: true, message: 'Current focus session has been stopped and reset.' };
        }

        // ==========================================
        // 5. WELLNESS & HYDRATION OPERATIONS
        // ==========================================
        case 'log_water': {
          const glassesToAdd = parseInt(payload.amount || payload.glasses || 1, 10);
          const current = store.waterLogs?.[targetDate] || 0;
          const newTotal = current + glassesToAdd;
          store.logWater(targetDate, newTotal);
          toast.success(`Logged ${glassesToAdd} glass(es) water (${newTotal} total)`);
          return { success: true, message: `Logged ${glassesToAdd} glass(es) of water for ${targetDate} (Total: ${newTotal}/${store.waterGoal || 8}).` };
        }

        case 'log_sleep': {
          const hours = parseFloat(payload.hours || 7.5);
          const qualityRaw = payload.quality ?? 7;
          const qualityMap = { poor: 3, bad: 2, fair: 5, okay: 5, average: 5, good: 7, great: 9, excellent: 10, optimal: 10 };
          const qualityNum = typeof qualityRaw === 'number'
            ? Math.max(1, Math.min(10, Math.round(qualityRaw)))
            : (Number.isFinite(Number(qualityRaw))
              ? Math.max(1, Math.min(10, Math.round(Number(qualityRaw))))
              : (qualityMap[String(qualityRaw).trim().toLowerCase()] ?? 7));
          store.logSleep(targetDate, {
            hours,
            durationMinutes: Math.round(hours * 60),
            quality: qualityNum,
            ...(payload.start ? { start: payload.start } : {}),
            ...(payload.end ? { end: payload.end } : {}),
            ...(payload.notes ? { notes: payload.notes } : {}),
            deepSleepHours: payload.deepSleepHours || 2.0
          });
          toast.success(`Sleep logged: ${hours} hrs (${qualityNum}/10)`);
          return { success: true, message: `Recorded ${hours} hours of sleep (${qualityNum}/10) for ${targetDate}.` };
        }

        case 'log_walking': {
          const steps = parseInt(payload.steps || 5000, 10);
          store.logWalkingActivity(steps, targetDate);
          toast.success(`Logged ${steps.toLocaleString()} steps`);
          return { success: true, message: `Recorded ${steps.toLocaleString()} steps for ${targetDate}.` };
        }

        // ==========================================
        // 6. DIET & NUTRITION OPERATIONS (Diet OS)
        // ==========================================
        case 'log_food': {
          const rawName = payload.name || payload.foodName || 'Meal Entry';
          const mealType = payload.mealType || payload.meal || 'Lunch';
          const quantity = parseFloat(payload.quantity || payload.quantityGrams || 100);
          const unit = payload.unit || 'g';

          // Match in food database for real authoritative nutrients
          const allFoods = [...(store.customFoods || [])];
          const matched = matchFoodItem(rawName, allFoods);

          let nutrients;
          let foodName = rawName;
          let foodCategory = 'General';
          let rawOrCooked = payload.rawOrCooked || 'cooked';

          if (matched) {
            nutrients = calculateEntryNutrients(matched.food, quantity, unit);
            foodName = matched.food.name;
            foodCategory = matched.food.category || 'General';
            rawOrCooked = matched.food.rawOrCooked || rawOrCooked;
          } else if (payload.calculatedNutrients) {
            nutrients = payload.calculatedNutrients;
          } else {
            nutrients = {
              calories: Math.round(parseFloat(payload.calories || 200)),
              protein: Math.round(parseFloat(payload.protein || 10) * 10) / 10,
              carbs: Math.round(parseFloat(payload.carbs || 25) * 10) / 10,
              fat: Math.round(parseFloat(payload.fat || 5) * 10) / 10,
              fiber: Math.round(parseFloat(payload.fiber || 2) * 10) / 10,
              sugar: 0,
              sodium: 100
            };
          }

          store.addDietEntry({
            foodName,
            category: foodCategory,
            meal: mealType,
            quantity,
            unit,
            rawOrCooked,
            calculatedNutrients: nutrients
          }, targetDate);

          toast.success(`Food logged: "${foodName}" (${nutrients.calories} kcal)`);
          return {
            success: true,
            action: actionType,
            message: `Logged ${quantity} ${unit} of ${foodName} (${nutrients.calories} kcal, ${nutrients.protein}g protein) under ${mealType}.`
          };
        }

        case 'log_meal': {
          const mealType = payload.mealType || payload.meal || 'Lunch';
          const items = Array.isArray(payload.items) ? payload.items : [];

          if (items.length === 0 && payload.description) {
            const parsed = parseNaturalFoodDescription(payload.description, store.customFoods || []);
            store.logMeal(parsed.mealType, parsed.items, targetDate);
            return {
              success: true,
              action: actionType,
              message: `Logged ${parsed.items.length} items to ${parsed.mealType} (${parsed.totals.calories} kcal, ${parsed.totals.protein}g protein).`
            };
          }

          store.logMeal(mealType, items, targetDate);
          return {
            success: true,
            action: actionType,
            message: `Logged ${items.length} items to ${mealType} for ${targetDate}.`
          };
        }

        case 'update_food_entry': {
          const query = payload.id || payload.name || payload.foodName;
          const dayEntries = store.dietEntries?.[targetDate] || [];
          const entry = dayEntries.find(e =>
            e.id === query ||
            normStr(e.foodName || e.name).includes(normStr(query))
          );
          if (!entry) throw new Error(`Could not find food entry matching "${query}" on ${targetDate}.`);

          const updates = {};
          if (payload.quantity !== undefined) updates.quantity = parseFloat(payload.quantity);
          if (payload.unit) updates.unit = payload.unit;
          if (payload.meal || payload.mealType) updates.meal = payload.meal || payload.mealType;

          store.updateDietEntry(entry.id, targetDate, updates);
          return {
            success: true,
            action: actionType,
            message: `Updated food entry "${entry.foodName || entry.name}".`
          };
        }

        case 'delete_food':
        case 'delete_food_entry': {
          const query = String(payload.id || payload.name || payload.foodName || '').trim();
          const dayEntries = store.dietEntries?.[targetDate] || [];
          if (!dayEntries.length) {
            throw new Error(`No food entries logged on ${targetDate} to delete.`);
          }
          const lowerQ = normStr(query);
          let entry = null;

          // Support deleting the most recent / previous entry ("previous", "last", "latest", "recent", "previous entry")
          if (!lowerQ || /^(previous|last|latest|recent|prev|old|it|that|this)(\s+(one|entry|meal|food|item))?$/i.test(lowerQ)) {
            entry = dayEntries[dayEntries.length - 1];
          } else {
            // 1. Exact ID match
            entry = dayEntries.find(e => e.id === query);
            // 2. Exact name match (prefer latest duplicate)
            if (!entry) {
              entry = [...dayEntries].reverse().find(e => normStr(e.foodName || e.name) === lowerQ);
            }
            // 3. Substring match (prefer latest duplicate)
            if (!entry) {
              entry = [...dayEntries].reverse().find(e =>
                normStr(e.foodName || e.name).includes(lowerQ) ||
                lowerQ.includes(normStr(e.foodName || e.name))
              );
            }
          }

          if (!entry) throw new Error(`Could not find food entry matching "${query}" on ${targetDate}.`);
          store.deleteDietEntry(entry.id, targetDate);
          const label = entry.foodName || entry.name || 'food item';
          toast.success(`Removed food entry: "${label}"`);
          store.recordToolExecution?.({
            tool: 'delete_food',
            payload: { query, deletedId: entry.id, deletedName: label, targetDate },
            status: 'success'
          });
          return { success: true, action: 'delete_food', deletedId: entry.id, message: `Deleted "${label}" (${entry.quantity || ''} ${entry.unit || ''}) from ${targetDate}.`.replace(/\s+\)/g, ')') };
        }

        case 'create_custom_food': {
          store.addCustomFood({
            name: payload.name || payload.foodName || 'Custom Food',
            category: payload.category || 'Custom Foods',
            servingSize: Number(payload.servingSize) || 100,
            servingUnit: payload.servingUnit || 'g',
            calories: Number(payload.calories) || 0,
            protein: Number(payload.protein) || 0,
            carbs: Number(payload.carbs) || 0,
            fat: Number(payload.fat) || 0,
            fiber: Number(payload.fiber) || 0,
            sugar: Number(payload.sugar) || 0,
            sodium: Number(payload.sodium) || 0,
            rawOrCooked: payload.rawOrCooked || 'cooked'
          });
          return {
            success: true,
            action: actionType,
            message: `Created custom food "${payload.name || payload.foodName}".`
          };
        }

        case 'create_recipe': {
          const ingredients = payload.ingredients || [];
          const servings = Number(payload.servings) || 1;
          const calculated = calculateRecipeNutrients(ingredients, servings);

          store.saveRecipe({
            name: payload.name || 'Custom Recipe',
            servings,
            ingredients,
            totals: calculated.total,
            perServing: calculated.perServing
          });
          return {
            success: true,
            action: actionType,
            message: `Saved recipe "${payload.name}" (${servings} servings, ${calculated.perServing.calories} kcal/serving).`
          };
        }

        case 'save_meal_template': {
          store.saveMealTemplate({
            name: payload.name || 'My Meal Template',
            items: payload.items || []
          });
          return {
            success: true,
            action: actionType,
            message: `Saved meal template "${payload.name}".`
          };
        }

        // ==========================================
        // 7. GYM & WORKOUT OPERATIONS
        // ==========================================
        case 'complete_workout': {
          await store.completeWorkout(targetDate);
          toast.success(`Workout completed for ${targetDate}! (+XP awarded)`);
          return { success: true, message: `Workout marked complete for ${targetDate}. High discipline!` };
        }

        case 'reset_workout': {
          store.resetWorkout(targetDate);
          toast.success(`Workout reset for ${targetDate}`);
          return { success: true, message: `Reset workout session for ${targetDate}.` };
        }

        // ==========================================
        // 8. SYSTEM & SETTINGS OPERATIONS
        // ==========================================
        case 'toggle_theme': {
          store.toggleTheme();
          const newTheme = useStore.getState().theme;
          toast.success(`Theme switched to ${newTheme}`);
          return { success: true, message: `Switched system theme to ${newTheme}.` };
        }

        case 'navigate_page':
        case 'set_page': {
          const page = payload.page || payload.pageId || 'dashboard';
          store.setPage(page);
          return { success: true, message: `Navigated to ${page}.` };
        }

        case 'export_data': {
          const dataStr = store.exportData('json');
          return {
            success: true,
            message: `Generated application data backup JSON payload (${(dataStr.length / 1024).toFixed(1)} KB).`
          };
        }

        // ==========================================
        // 9. NOTES & SCRATCHPAD OPERATIONS
        // ==========================================
        case 'create_note':
        case 'add_note': {
          const rawText = payload.text || payload.content || payload.title || payload.note || 'New Note';
          const cleanText = String(rawText).replace(/^["']|["']$/g, '').trim();
          store.addQuickNote(targetDate, cleanText);
          store.addMissionNote(targetDate, cleanText);
          toast.success(`Note captured: "${cleanText}"`);
          return {
            success: true,
            action: actionType,
            message: `Captured note "${cleanText}" for ${targetDate} in Neural Scratchpad & Mission Debrief.`,
            targetDate
          };
        }

        case 'delete_note': {
          const query = payload.text || payload.title || payload.id;
          store.deleteQuickNote(targetDate, query);
          store.deleteMissionNote(targetDate, query);
          toast.success(`Note deleted: "${query}"`);
          return {
            success: true,
            action: actionType,
            message: `Deleted note "${query}" from ${targetDate}.`
          };
        }

        // ==========================================
        // 9B. DIARY OS OPERATIONS
        // ==========================================
        case 'create_diary_entry':
        case 'add_diary_entry': {
          const raw = payload.title || payload.text || payload.content || 'Daily Reflection';
          const clean = String(raw).replace(/^["']|["']$/g, '').trim();
          const title = payload.title && payload.title !== clean ? payload.title : (clean.length > 50 ? clean.slice(0, 47) + '...' : clean);
          const entry = store.addDiaryEntry({
            title,
            content: payload.content || clean,
            date: targetDate,
            categoryId: payload.categoryId || 'daily_journal',
            tags: payload.tags || ['jarvis', 'reflection']
          });
          toast.success(`Preserved in Diary OS: "${title}"`);
          return {
            success: true,
            action: actionType,
            message: `Recorded diary entry "${title}" in Diary OS for ${targetDate}.`,
            entryId: entry?.id
          };
        }

        case 'delete_diary_entry': {
          const query = payload.id || payload.title;
          const entries = store.diaryEntries || [];
          const match = entries.find(e => e.id === query || normStr(e.title) === normStr(query));
          if (!match) throw new Error(`Could not find diary entry matching "${query}".`);
          store.deleteDiaryEntry(match.id);
          toast.success(`Removed diary entry: "${match.title}"`);
          return {
            success: true,
            action: actionType,
            message: `Deleted diary entry "${match.title}".`
          };
        }

        case 'create_project': {
          store.addProject({
            title: payload.title || payload.name,
            description: payload.description || '',
            category: payload.category || 'Work',
            deadline: payload.deadline || '',
            milestones: Array.isArray(payload.milestones) ? payload.milestones.map(m => ({ id: `m_${Date.now()}_${Math.random()}`, title: typeof m === 'string' ? m : m.title, completed: false })) : []
          });
          return {
            success: true,
            action: actionType,
            message: `Initiated project "${payload.title || payload.name}".`
          };
        }

        case 'delete_project': {
          const proj = (store.projects || []).find(p => p.id === payload.id || normStr(p.title) === normStr(payload.title || payload.name));
          if (!proj) throw new Error(`Project "${payload.title || payload.name || payload.id}" not found.`);
          store.deleteProject(proj.id);
          return {
            success: true,
            action: actionType,
            message: `Deleted project "${proj.title}".`
          };
        }

        case 'create_goal': {
          store.addGoal({
            title: payload.title || payload.name,
            description: payload.description || '',
            category: payload.category || 'Personal',
            timeHorizon: payload.timeHorizon || 'short_term',
            targetDate: payload.targetDate || ''
          });
          return {
            success: true,
            action: actionType,
            message: `Defined strategic goal "${payload.title || payload.name}".`
          };
        }

        case 'delete_goal': {
          const g = (store.goals || []).find(goal => goal.id === payload.id || normStr(goal.title) === normStr(payload.title || payload.name));
          if (!g) throw new Error(`Goal "${payload.title || payload.name || payload.id}" not found.`);
          store.deleteGoal(g.id);
          return {
            success: true,
            action: actionType,
            message: `Deleted goal "${g.title}".`
          };
        }

        case 'save_to_brain':
        case 'add_brain_item': {
          store.addBrainItem({
            title: payload.title || 'Knowledge Node',
            content: payload.content || payload.text || '',
            type: payload.type || 'note',
            tags: payload.tags || []
          });
          return {
            success: true,
            action: actionType,
            message: `Stored node "${payload.title || 'Knowledge Node'}" in Second Brain.`
          };
        }

        case 'log_study_session': {
          store.logStudySession({
            courseId: payload.courseId || '',
            subject: payload.subject || 'General',
            durationMinutes: Number(payload.durationMinutes || payload.duration) || 30,
            topicsCovered: payload.topicsCovered || payload.topic || '',
            date: targetDate
          });
          return {
            success: true,
            action: actionType,
            message: `Logged ${payload.durationMinutes || 30}m study session for ${payload.subject || 'General'}.`
          };
        }

        case 'create_automation': {
          store.addAutomation({
            name: payload.name || 'Automated Protocol',
            triggerType: payload.triggerType || 'schedule',
            triggerConfig: payload.triggerConfig || { time: '08:00 AM' },
            actionType: payload.actionType || 'apply_routines'
          });
          return {
            success: true,
            action: actionType,
            message: `Primed automation "${payload.name || 'Automated Protocol'}".`
          };
        }

        case 'add_memory': {
          store.addJarvisMemory(payload.key, payload.value);
          return {
            success: true,
            action: actionType,
            message: `Established persistent memory for "${payload.key}".`
          };
        }

        // ==========================================
        // 10. REAL CALENDAR OPERATIONS
        // ==========================================
        case 'create_calendar_event': {
          const summary = payload.summary || payload.title || payload.name || 'New Calendar Event';
          const start = payload.start || payload.startTime || targetDate;
          const end = payload.end || payload.endTime || null;
          const location = payload.location || '';
          const description = payload.description || '';

          const res = await calendarClientService.createEvent({
            summary,
            start,
            end,
            location,
            description
          });

          if (res.event) {
            store.addCalendarEvent(res.event);
          }
          toast.success(`Event scheduled: "${summary}"`);
          store.recordToolExecution({
            tool: 'create_calendar_event',
            payload,
            status: 'success'
          });

          return {
            success: true,
            action: actionType,
            message: `Scheduled "${summary}" in Google Calendar for ${start}.`,
            event: res.event
          };
        }

        case 'delete_calendar_event': {
          const query = payload.id || payload.eventId || payload.summary || payload.title;
          const events = store.calendarEvents || [];
          const matched = events.find(e => e.id === query || normStr(e.summary) === normStr(query));
          const eventId = matched ? matched.id : query;

          await calendarClientService.deleteEvent(eventId);
          store.removeCalendarEvent(eventId);

          toast.success(`Calendar event deleted`);
          store.recordToolExecution({
            tool: 'delete_calendar_event',
            payload,
            status: 'success'
          });

          return {
            success: true,
            action: actionType,
            message: `Deleted calendar event "${matched?.summary || query}".`
          };
        }

        case 'sync_calendar': {
          const res = await calendarClientService.syncCalendar();
          if (res.events) {
            store.setCalendarEvents(res.events);
          }
          store.setCalendarSyncStatus({
            isConnected: true,
            lastSync: res.lastSync || new Date().toISOString(),
            cachedCount: res.count || 0
          });
          toast.success(`Synchronized ${res.count || 0} calendar events`);
          store.recordToolExecution({
            tool: 'sync_calendar',
            result: res,
            status: 'success'
          });
          return {
            success: true,
            action: actionType,
            message: `Successfully synchronized ${res.count || 0} events from Google Calendar.`
          };
        }

        default:
          throw new Error(`Unrecognized application action: "${actionType}"`);
      }
    } catch (err) {
      console.error(`[ActionExecutionService] Failed to execute "${actionType}":`, err);
      toast.error(err.message || 'Action execution failed');
      return {
        success: false,
        error: err.message
      };
    }
  }

  /**
   * Extracts ALL executable action directives emitted by JARVIS in exact order
   * (e.g., Delete food BEFORE Log meal when replacing an entry).
   */
  static extractExecutableActions(text = '') {
    if (!text || typeof text !== 'string') return [];
    const actions = [];

    // 1. Structured ```action / ```json fenced blocks
    const blockRegex = /```(?:action|json)\s*\n([\s\S]*?)\n```/gi;
    let blockMatch;
    while ((blockMatch = blockRegex.exec(text)) !== null) {
      try {
        const parsed = JSON.parse(blockMatch[1]);
        const list = Array.isArray(parsed) ? parsed : [parsed];
        for (const item of list) {
          if (item && (item.action || item.type)) {
            actions.push({
              type: item.action || item.type,
              payload: item.payload || item
            });
          }
        }
      } catch {}
    }

    // 2. Line-by-line directive parsing (preserves exact order!)
    const linePatterns = [
      { rx: /(?:^|\n)\s*[-*•`]?\s*(?:delete|remove)\s+food[:\s]+["']([^"']+)["']/gi, type: 'delete_food', map: (m) => ({ name: m[1].trim() }) },
      { rx: /(?:^|\n)\s*[-*•`]?\s*(?:delete|remove)\s+food[:\s]+([^\n`.,]+)/gi, type: 'delete_food', map: (m) => ({ name: m[1].trim() }) },
      { rx: /(?:^|\n)\s*[-*•`]?\s*(?:delete|remove)\s+task[:\s]+["']([^"']+)["']/gi, type: 'delete_task', map: (m) => ({ title: m[1].trim() }) },
      { rx: /(?:^|\n)\s*[-*•`]?\s*(?:complete|finish|mark)\s+task[:\s]+["']([^"']+)["']/gi, type: 'complete_task', map: (m) => ({ title: m[1].trim() }) },
      { rx: /(?:^|\n)\s*[-*•`]?\s*create\s+task[:\s]+["']([^"']+)["']/gi, type: 'create_task', map: (m) => ({ title: m[1].trim() }) },
      { rx: /(?:^|\n)\s*[-*•`]?\s*(?:add|save)\s+note[:\s]+["']([^"']+)["']/gi, type: 'create_note', map: (m) => ({ text: m[1].trim(), title: m[1].trim() }) },
      { rx: /(?:^|\n)\s*[-*•`]?\s*(?:delete|remove)\s+note[:\s]+["']([^"']+)["']/gi, type: 'delete_note', map: (m) => ({ text: m[1].trim(), title: m[1].trim() }) },
      { rx: /(?:^|\n)\s*[-*•`]?\s*create\s+habit[:\s]+["']([^"']+)["']/gi, type: 'create_habit', map: (m) => ({ title: m[1].trim() }) },
      { rx: /(?:^|\n)\s*[-*•`]?\s*(?:mark habit complete|log habit|check off habit)[:\s]+["']([^"']+)["']/gi, type: 'log_habit', map: (m) => ({ title: m[1].trim() }) },
      { rx: /(?:^|\n)\s*[-*•`]?\s*(?:delete|remove)\s+habit[:\s]+["']([^"']+)["']/gi, type: 'delete_habit', map: (m) => ({ title: m[1].trim() }) },
      { rx: /(?:^|\n)\s*[-*•`]?\s*create\s+routine[:\s]+["']([^"']+)["']/gi, type: 'create_routine', map: (m) => ({ title: m[1].trim() }) },
      { rx: /(?:^|\n)\s*[-*•`]?\s*(?:delete|remove)\s+routine[:\s]+["']([^"']+)["']/gi, type: 'delete_routine', map: (m) => ({ title: m[1].trim() }) },
      { rx: /(?:^|\n)\s*[-*•`]?\s*log\s+meal[:\s]+["']([^"']+)["']/gi, type: 'log_meal', map: (m) => ({ description: m[1].trim() }) },
      { rx: /(?:^|\n)\s*[-*•`]?\s*log\s+food[:\s]+["']([^"']+)["']/gi, type: 'log_food', map: (m) => ({ name: m[1].trim() }) },
      { rx: /(?:^|\n)\s*[-*•`]?\s*start\s+focus\s+session[:\s]+(\d+)/gi, type: 'start_focus', map: (m) => ({ duration: parseInt(m[1], 10) || 25 }) },
      { rx: /(?:^|\n)\s*[-*•`]?\s*log\s+water[:\s]+(\d+)/gi, type: 'log_water', map: (m) => ({ amount: parseInt(m[1], 10) || 1 }) },
      { rx: /(?:^|\n)\s*[-*•`]?\s*log\s+sleep[:\s]+(\d+(?:\.\d+)?)/gi, type: 'log_sleep', map: (m) => ({ hours: parseFloat(m[1]) || 7.5 }) },
      { rx: /(?:^|\n)\s*[-*•`]?\s*log\s+walking[:\s]+(\d+)/gi, type: 'log_walking', map: (m) => ({ steps: parseInt(m[1], 10) || 5000 }) },
      { rx: /(?:^|\n)\s*[-*•`]?\s*create\s+diary\s+entry[:\s]+["']([^"']+)["']/gi, type: 'create_diary_entry', map: (m) => ({ title: m[1].trim(), text: m[1].trim() }) },
      { rx: /(?:^|\n)\s*[-*•`]?\s*(?:delete|remove)\s+diary\s+entry[:\s]+["']([^"']+)["']/gi, type: 'delete_diary_entry', map: (m) => ({ id: m[1].trim(), title: m[1].trim() }) },
      { rx: /(?:^|\n)\s*[-*•`]?\s*complete\s+workout\b/gi, type: 'complete_workout', map: () => ({}) },
    ];

    const seen = new Set(actions.map(a => `${a.type}:${JSON.stringify(a.payload)}`));
    const found = [];

    for (const { rx, type, map } of linePatterns) {
      let m;
      while ((m = rx.exec(text)) !== null) {
        const payload = map(m);
        const key = `${type}:${JSON.stringify(payload)}`;
        if (seen.has(key)) continue;
        // Skip duplicate unquoted delete_food if exact quoted match already captured at same index
        if (type === 'delete_food' && found.some(f => f.type === 'delete_food' && Math.abs(f.index - m.index) < 4)) continue;
        seen.add(key);
        found.push({ index: m.index, type, payload });
      }
    }

    found.sort((a, b) => a.index - b.index);
    for (const f of found) {
      actions.push({ type: f.type, payload: f.payload });
    }

    return actions;
  }

  /**
   * Automatically detects and executes direct user commands (e.g. food logging,
   * deletion, replacement, hydration, task creation, diary capture) autonomously when permissions allow.
   */
  static async detectAndExecuteDirectCommand(userText = '', options = {}) {
    const store = useStore.getState();
    const permissions = store.integrationPermissions || {};
    if (permissions.autonomousActions === false) return null;

    const trimmed = (userText || '').trim();
    if (!trimmed) return null;

    // 0. Direct Delete / Undo Previous Food Entry (e.g. "delete the previous one", "remove basmati rice", "undo last meal")
    const targetDateDefault = resolveNaturalDate(options.date || 'today');
    const delFoodExplicit = trimmed.match(/^(?:delete|remove|undo|clear)\s+(?:the\s+)?(?:food|meal|entry|diet(?:\s+entry)?)\s*[:\s]+["']?([^"']+?)["']?$/i);
    const delPrevFood = trimmed.match(/(?:delete|remove|undo)\s+(?:the\s+)?(?:previous|last|latest|earlier)\s+(?:one|food|meal|entry|item)\b/i);
    const recentMsgs = Array.isArray(options.recentMessages) ? options.recentMessages : [];
    const lastTopicWasFood = recentMsgs.slice(-4).some(m =>
      /\b(log\s+meal|rice|egg|chicken|paneer|dal|roti|calories|protein|snack|breakfast|lunch|dinner|food|kcal)\b/i.test(m?.content || '')
    );

    if (delFoodExplicit || (delPrevFood && (lastTopicWasFood || (store.dietEntries?.[targetDateDefault] || []).length > 0))) {
      const rawTarget = delFoodExplicit ? delFoodExplicit[1].trim() : 'previous';
      const delRes = await this.executeAction('delete_food', { name: rawTarget, date: targetDateDefault });
      return {
        executed: Boolean(delRes?.success),
        action: 'delete_food',
        message: delRes?.success ? delRes.message : (delRes?.error || 'Could not find matching food entry to delete.'),
        results: [delRes]
      };
    }

    // 0B. Direct Task Complete / Delete
    const delTaskCmd = trimmed.match(/^(?:delete|remove)\s+task[:\s]+["']?([^"']+?)["']?$/i);
    if (delTaskCmd) {
      const res = await this.executeAction('delete_task', { title: delTaskCmd[1].trim(), date: targetDateDefault });
      return { executed: Boolean(res?.success), action: 'delete_task', message: res?.message || res?.error, results: [res] };
    }
    const compTaskCmd = trimmed.match(/^(?:complete|finish|mark)\s+task[:\s]+["']?([^"']+?)["']?(?:\s+done|\s+complete)?$/i);
    if (compTaskCmd) {
      const res = await this.executeAction('complete_task', { title: compTaskCmd[1].trim(), date: targetDateDefault });
      return { executed: Boolean(res?.success), action: 'complete_task', message: res?.message || res?.error, results: [res] };
    }

    // 0C. Direct Delete Note
    const delNoteCmd = trimmed.match(/^(?:delete|remove)\s+note[:\s]+["']?([^"']+?)["']?$/i);
    if (delNoteCmd) {
      const res = await this.executeAction('delete_note', { text: delNoteCmd[1].trim(), date: targetDateDefault });
      return { executed: Boolean(res?.success), action: 'delete_note', message: res?.message || res?.error, results: [res] };
    }

    // 0D. Direct Habit Complete
    const habitCmd = trimmed.match(/^(?:mark|complete|log|check off)\s+habit[:\s]+["']?([^"']+?)["']?(?:\s+done|\s+complete)?$/i);
    if (habitCmd) {
      const res = await this.executeAction('log_habit', { title: habitCmd[1].trim(), date: targetDateDefault });
      return { executed: Boolean(res?.success), action: 'log_habit', message: res?.message || res?.error, results: [res] };
    }

    // 0E. Direct Sleep / Walking Log
    const sleepCmd = trimmed.match(/\blog\s+(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours?)\s+(?:of\s+)?sleep\b/i);
    if (sleepCmd) {
      const res = await this.executeAction('log_sleep', { hours: parseFloat(sleepCmd[1]), date: targetDateDefault });
      return { executed: Boolean(res?.success), action: 'log_sleep', message: res?.message || res?.error, results: [res] };
    }
    const walkCmd = trimmed.match(/\blog\s+(\d[\d,]*)\s+steps?\b/i);
    if (walkCmd) {
      const steps = parseInt(walkCmd[1].replace(/,/g, ''), 10);
      const res = await this.executeAction('log_walking', { steps, date: targetDateDefault });
      return { executed: Boolean(res?.success), action: 'log_walking', message: res?.message || res?.error, results: [res] };
    }

    // 1. Direct Meal / Food Logging Command
    const isQuestionOrInquiry = (
      trimmed.includes('?') ||
      trimmed.match(/^(?:what|did|have|how|show|tell|list|review|is|are|can)\b/i) ||
      trimmed.match(/\b(?:what did i|what have i|what was|what were|what is|how much|how many)\b/i)
    );

    const isFoodLog = !isQuestionOrInquiry && (
      trimmed.match(/\b(log\s+it|log\s+this|track\s+it|record\s+it)\b/i) ||
      trimmed.match(/\b(i have it|i have had|i have eaten|i ate|i had|i consumed)\b/i) ||
      trimmed.match(/^(?:log|record|add)\s+(?:meal|food|diet|lunch|dinner|breakfast|snack)[:\s]*/i) ||
      trimmed.match(/^(?:log|record|add)\s+\d+\s*(?:g|grams?|kg|bowl|bowls?|piece|pieces?|plate|plates?|serving|servings?|glass|cups?)\b/i)
    );

    if (isFoodLog) {
      const parsed = parseNaturalFoodDescription(trimmed, store.customFoods || []);
      if (parsed.isValid && parsed.items.length > 0) {
        const targetDate = resolveNaturalDate(options.date || 'today');
        store.logMeal(parsed.mealType, parsed.items, targetDate);
        
        const summary = parsed.items.map(i => `${i.quantity}${i.unit} ${i.foodName}`).join(', ');
        toast.success(`Logged ${summary} (${parsed.totals.calories} kcal)`);
        
        store.recordToolExecution({
          tool: 'log_meal',
          payload: { text: trimmed, mealType: parsed.mealType, items: parsed.items, targetDate },
          result: { totals: parsed.totals, itemsCount: parsed.items.length },
          status: 'success'
        });

        return {
          executed: true,
          action: 'log_meal',
          message: `Logged ${parsed.items.length} item(s) to ${parsed.mealType} (${parsed.totals.calories} kcal, ${parsed.totals.protein}g protein): ${summary}.`,
          parsed
        };
      }
    }

    // 2. Direct Hydration Command (e.g. "log 2 glasses of water", "drank 3 glasses of water")
    const waterMatch = trimmed.match(/(?:drink|drank|log|hydrate)\s+(\d+)\s*(?:glasses|glass|cups|cups of|glasses of)?\s*(?:water)?/i) ||
                       trimmed.match(/(?:log|add)\s+(\d+)\s*(?:glasses|glass)\s*of\s*water/i);
    if (waterMatch) {
      const amount = parseInt(waterMatch[1], 10);
      if (amount > 0 && amount <= 30) {
        const targetDate = resolveNaturalDate(options.date || 'today');
        store.logWater(targetDate, amount);
        toast.success(`Logged ${amount} glass${amount > 1 ? 'es' : ''} of water`);
        return {
          executed: true,
          action: 'log_water',
          message: `Logged ${amount} glass${amount > 1 ? 'es' : ''} of water to hydration tracker.`
        };
      }
    }

    // 3. Direct Task Creation Command (e.g. "create task Buy milk", "add task Prepare slides for tomorrow")
    const taskMatch = trimmed.match(/^(?:create|add|schedule)\s+task[:\s]+"([^"]+)"/i) ||
                      trimmed.match(/^(?:create|add)\s+task[:\s]+(.+)$/i) ||
                      trimmed.match(/^(?:remind me to|create a task to)\s+(.+)$/i);
    if (taskMatch) {
      const taskTitle = taskMatch[1].trim();
      if (taskTitle.length > 1 && !taskTitle.toLowerCase().startsWith('what') && !taskTitle.toLowerCase().startsWith('show')) {
        const targetDate = resolveNaturalDate(options.date || 'today');
        store.addTask({
          title: taskTitle,
          priority: 'Medium',
          category: 'Work',
          completed: false
        }, targetDate);
        toast.success(`Task scheduled: "${taskTitle}"`);
        return {
          executed: true,
          action: 'create_task',
          message: `Scheduled task "${taskTitle}" for ${targetDate}.`
        };
      }
    }

    // 4. Direct Quick Note (e.g. "add note Review codebase", "note down Call client")
    const noteMatch = trimmed.match(/^(?:note down|take note|add note|save note)[:\s]+(.+)$/i);
    if (noteMatch) {
      const noteText = noteMatch[1].trim();
      if (noteText.length > 1) {
        const targetDate = resolveNaturalDate(options.date || 'today');
        store.addQuickNote(targetDate, noteText);
        store.addMissionNote(targetDate, noteText);
        toast.success(`Note captured: "${noteText}"`);
        return {
          executed: true,
          action: 'create_note',
          message: `Captured note "${noteText}" in scratchpad & mission debrief.`
        };
      }
    }

    // 5. Direct Diary OS Entry (e.g. "add to diary Today was great", "write diary entry Learned WebAssembly")
    const diaryMatch = trimmed.match(/^(?:add to diary|write in diary|write diary entry|dear diary|save to diary)[:\s]+(.+)$/i);
    if (diaryMatch) {
      const diaryText = diaryMatch[1].trim();
      if (diaryText.length > 1) {
        const targetDate = resolveNaturalDate(options.date || 'today');
        store.addDiaryEntry({
          title: diaryText.length > 40 ? diaryText.slice(0, 37) + '...' : diaryText,
          content: diaryText,
          date: targetDate,
          categoryId: 'daily_journal',
          tags: ['jarvis']
        });
        toast.success(`Diary entry preserved`);
        return {
          executed: true,
          action: 'create_diary_entry',
          message: `Saved entry to Diary OS for ${targetDate}.`
        };
      }
    }

    // 6. Direct Workout Complete
    if (trimmed.match(/^(?:mark workout complete|workout complete|workout done|finished workout)$/i)) {
      const targetDate = resolveNaturalDate(options.date || 'today');
      await store.completeWorkout(targetDate);
      toast.success(`Workout completed for ${targetDate}!`);
      return {
        executed: true,
        action: 'complete_workout',
        message: `Marked workout completed for ${targetDate}.`
      };
    }

    // 7. Direct Focus Timer (e.g. "start 25 min focus", "start focus session")
    const focusMatch = trimmed.match(/^(?:start|begin)\s+(\d+)\s*(?:min|mins|minute|minutes)?\s*(?:focus|pomodoro)/i);
    if (focusMatch) {
      const mins = parseInt(focusMatch[1], 10) || 25;
      if (typeof store.startFocusSession === 'function') {
        store.startFocusSession(mins);
      }
      toast.success(`Focus session primed: ${mins}m`);
      return {
        executed: true,
        action: 'start_focus',
        message: `Primed a ${mins}-minute focus session.`
      };
    }

    return null;
  }
}
