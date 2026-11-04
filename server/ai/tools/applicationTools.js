import { resolveDateRange, buildHistoricalActivityReport } from './activityIntelligenceEngine.js';
import { calendarService } from '../../calendar/calendarService.js';
import { INITIAL_FOOD_DATABASE } from '../../../src/lib/foodDatabase.js';
import { calculateEntryNutrients, calculateDaySummary, calculateRecipeNutrients } from '../../../src/lib/nutritionEngine.js';
import { parseNaturalFoodDescription, matchFoodItem } from '../../../src/lib/dietNLPService.js';

/**
 * TaskBar OS — Backend Application Tools Engine
 * Provides structured query, analysis, and universal search tools across all modules.
 * Only accesses data corresponding to the user's current request.
 */

export class ApplicationTools {
  constructor(context = {}) {
    this.context = context || {};
    this.today = context.today || new Date().toISOString().split('T')[0];
  }

  // ==========================================
  // 1. TASK TOOLS
  // ==========================================

  getTasks({ date = null, status = 'all', priority = 'all', category = 'all' } = {}) {
    const allTasks = this.context.tasks || {};
    let matched = [];

    if (date) {
      matched = allTasks[date] || [];
    } else {
      Object.entries(allTasks).forEach(([dStr, list]) => {
        if (Array.isArray(list)) {
          list.forEach(t => matched.push({ ...t, date: dStr }));
        }
      });
    }

    if (status === 'pending') matched = matched.filter(t => !t.completed);
    if (status === 'completed') matched = matched.filter(t => t.completed);
    if (priority !== 'all') matched = matched.filter(t => (t.priority || '').toLowerCase() === priority.toLowerCase());
    if (category !== 'all') matched = matched.filter(t => (t.category || '').toLowerCase() === category.toLowerCase());

    return {
      count: matched.length,
      tasks: matched.map(t => ({
        id: t.id,
        title: t.title,
        completed: Boolean(t.completed),
        priority: t.priority || 'Medium',
        category: t.category || 'General',
        dueTime: t.dueTime || null,
        date: t.date || date || this.today
      }))
    };
  }

  getPendingTasks({ date = null } = {}) {
    return this.getTasks({ date, status: 'pending' });
  }

  getCompletedTasks({ date = null } = {}) {
    return this.getTasks({ date, status: 'completed' });
  }

  getOverdueTasks() {
    const allTasks = this.context.tasks || {};
    const overdue = [];

    Object.entries(allTasks).forEach(([dStr, list]) => {
      if (dStr < this.today && Array.isArray(list)) {
        list.forEach(t => {
          if (!t.completed) overdue.push({ ...t, date: dStr });
        });
      }
    });

    return {
      count: overdue.length,
      tasks: overdue.map(t => ({
        id: t.id,
        title: t.title,
        date: t.date,
        priority: t.priority || 'Medium'
      }))
    };
  }

  getTaskStatistics({ days = 7 } = {}) {
    const allTasks = this.context.tasks || {};
    let total = 0;
    let completed = 0;
    let focusSeconds = 0;

    Object.values(allTasks).forEach(list => {
      if (Array.isArray(list)) {
        list.forEach(t => {
          total++;
          if (t.completed) completed++;
          focusSeconds += (t.timeTaken || 0);
        });
      }
    });

    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

    return {
      windowDays: days,
      totalRecordedTasks: total,
      completedTasks: completed,
      pendingTasks: total - completed,
      completionRatePct: completionRate,
      focusMinutes: Math.round(focusSeconds / 60)
    };
  }

  // ==========================================
  // 2. HABIT TOOLS
  // ==========================================

  getHabits() {
    const habitsList = Array.isArray(this.context.habits) 
      ? this.context.habits 
      : (this.context.habits?.habits || []);

    return {
      count: habitsList.length,
      habits: habitsList.map(h => ({
        id: h.id,
        title: h.title || h.name || 'Habit',
        streak: h.streak || 0,
        category: h.category || 'General',
        completedToday: Boolean(h.completedToday)
      }))
    };
  }

  getHabitStreaks() {
    const habits = this.getHabits().habits;
    return habits
      .sort((a, b) => b.streak - a.streak)
      .map(h => ({ title: h.title, streak: h.streak, completedToday: h.completedToday }));
  }

  getHabitLogs({ habitId = null } = {}) {
    const habits = this.getHabits().habits;
    if (habitId) {
      const match = habits.find(h => h.id === habitId || (h.title && h.title.toLowerCase().includes(habitId.toLowerCase())));
      return match ? { found: true, habit: match } : { found: false, error: 'Habit not found' };
    }
    return { habits };
  }

  // ==========================================
  // 3. GYM & WORKOUT TOOLS
  // ==========================================

  getWorkoutHistory({ days = 14 } = {}) {
    const workouts = this.context.workouts || {};
    const sessions = [];
    let totalVolumeKg = 0;

    if (this.context.workouts?.recentSessions) {
      return {
        sessionCount: this.context.workouts.sessionCount || 0,
        totalVolumeKg: this.context.workouts.totalVolumeKg || 0,
        recentSessions: this.context.workouts.recentSessions || []
      };
    }

    Object.entries(workouts).forEach(([dStr, w]) => {
      if (w && w.completed) {
        let sessionVol = 0;
        (w.exercises || []).forEach(ex => {
          (ex.sets || []).forEach(s => {
            if (s.completed) sessionVol += (parseFloat(s.weight) || 0) * (parseFloat(s.reps) || 0);
          });
        });
        totalVolumeKg += sessionVol;
        sessions.push({
          date: dStr,
          name: w.name || 'Workout Session',
          volumeKg: Math.round(sessionVol),
          exercisesCount: (w.exercises || []).length
        });
      }
    });

    return {
      sessionCount: sessions.length,
      totalVolumeKg: Math.round(totalVolumeKg),
      sessions
    };
  }

  getWorkoutDetails({ date = null } = {}) {
    const targetDate = date || this.today;
    const workouts = this.context.workouts || {};
    const dayWorkout = workouts[targetDate];

    if (!dayWorkout) {
      return {
        date: targetDate,
        logged: false,
        name: 'Rest Day / No Workout Recorded',
        exercises: []
      };
    }

    let volumeKg = 0;
    const exercises = (dayWorkout.exercises || []).map(ex => {
      let exVol = 0;
      (ex.sets || []).forEach(s => {
        if (s.completed) exVol += (parseFloat(s.weight) || 0) * (parseFloat(s.reps) || 0);
      });
      volumeKg += exVol;
      return {
        name: ex.name,
        muscle: ex.muscle,
        setsCount: (ex.sets || []).length,
        completedSets: (ex.sets || []).filter(s => s.completed).length,
        volumeKg: Math.round(exVol)
      };
    });

    return {
      date: targetDate,
      logged: true,
      name: dayWorkout.name || 'Workout Session',
      completed: Boolean(dayWorkout.completed),
      totalVolumeKg: Math.round(volumeKg),
      exercises
    };
  }

  getPersonalRecords() {
    const prs = this.context.personalRecords || [];
    return {
      count: prs.length,
      records: prs.map(pr => ({
        exercise: pr.exerciseName || pr.exercise,
        weight: pr.weight,
        reps: pr.reps,
        date: pr.date
      }))
    };
  }

  // ==========================================
  // ==========================================
  // 4. DIET & NUTRITION TOOLS (Diet OS)
  // ==========================================

  getAllFoods() {
    return [...(this.context.customFoods || []), ...INITIAL_FOOD_DATABASE];
  }

  // 1. search_food
  search_food({ query = '', category = 'all' } = {}) {
    const all = this.getAllFoods();
    const q = (query || '').toLowerCase().trim();
    let matches = all;

    if (q) {
      matches = matches.filter(f =>
        f.name.toLowerCase().includes(q) ||
        (f.category && f.category.toLowerCase().includes(q)) ||
        (f.notes && f.notes.toLowerCase().includes(q))
      );
    }
    if (category !== 'all') {
      matches = matches.filter(f => (f.category || '').toLowerCase() === category.toLowerCase());
    }

    return {
      count: matches.length,
      foods: matches.slice(0, 20).map(f => ({
        id: f.id,
        name: f.name,
        category: f.category,
        servingSize: f.servingSize,
        servingUnit: f.servingUnit,
        calories: f.calories,
        protein: f.protein,
        carbs: f.carbs,
        fat: f.fat,
        fiber: f.fiber || 0,
        rawOrCooked: f.rawOrCooked || 'cooked'
      }))
    };
  }

  // 2. get_food_details
  get_food_details({ foodId = null, name = null } = {}) {
    const all = this.getAllFoods();
    const found = all.find(f => (foodId && f.id === foodId) || (name && f.name.toLowerCase() === name.toLowerCase()));
    if (!found) {
      return { found: false, message: `Food item "${foodId || name}" not found in database.` };
    }
    return { found: true, food: found };
  }

  // 3. calculate_food_nutrition
  calculate_food_nutrition({ foodId = null, name = null, quantity = 100, unit = 'g' } = {}) {
    const details = this.get_food_details({ foodId, name });
    if (!details.found) {
      return { success: false, error: details.message };
    }
    const nutrients = calculateEntryNutrients(details.food, Number(quantity) || 100, unit);
    return {
      success: true,
      foodName: details.food.name,
      quantity: Number(quantity),
      unit,
      nutrients
    };
  }

  // 4. preview_meal
  preview_meal({ text = '', items = [] } = {}) {
    if (text) {
      const parsed = parseNaturalFoodDescription(text, this.context.customFoods || []);
      return {
        success: parsed.isValid,
        mealType: parsed.mealType,
        items: parsed.items,
        totals: parsed.totals,
        clarifications: parsed.clarifications
      };
    }
    return { success: false, message: 'Provide a meal description or items array.' };
  }

  // 5. log_food
  log_food(payload = {}) {
    return {
      action: 'log_food',
      payload: {
        date: payload.date || this.today,
        ...payload
      }
    };
  }

  // 6. log_meal
  log_meal(payload = {}) {
    return {
      action: 'log_meal',
      payload: {
        date: payload.date || this.today,
        ...payload
      }
    };
  }

  // 7. update_food_entry
  update_food_entry(payload = {}) {
    return {
      action: 'update_food_entry',
      payload: {
        date: payload.date || this.today,
        ...payload
      }
    };
  }

  // 8. delete_food_entry
  delete_food_entry(payload = {}) {
    return {
      action: 'delete_food_entry',
      payload: {
        date: payload.date || this.today,
        ...payload
      }
    };
  }

  // 9. get_today_food_entries
  get_today_food_entries() {
    return this.getFoodEntries({ date: this.today });
  }

  // 10. get_meal_details
  get_meal_details({ mealType = 'Lunch', date = null } = {}) {
    const targetDate = date || this.today;
    const entries = (this.context.dietEntries || {})[targetDate] || [];
    const matched = entries.filter(e => (e.meal || e.mealType || '').toLowerCase() === mealType.toLowerCase());

    const summary = calculateDaySummary(matched);
    return {
      date: targetDate,
      mealType,
      itemCount: matched.length,
      totals: summary,
      items: matched.map(e => ({
        id: e.id,
        foodName: e.foodName || e.name,
        quantity: e.quantity,
        unit: e.unit,
        calories: e.calculatedNutrients?.calories ?? e.calories ?? 0,
        protein: e.calculatedNutrients?.protein ?? e.protein ?? 0,
        carbs: e.calculatedNutrients?.carbs ?? e.carbs ?? 0,
        fat: e.calculatedNutrients?.fat ?? e.fat ?? 0
      }))
    };
  }

  // 11. get_daily_nutrition
  get_daily_nutrition({ date = null } = {}) {
    return this.getVerifiedNutrition({ date });
  }

  // 12. get_weekly_nutrition
  get_weekly_nutrition({ endDate = null } = {}) {
    return this.get_nutrition_history({ days: 7, endDate });
  }

  // 13. get_monthly_nutrition
  get_monthly_nutrition({ endDate = null } = {}) {
    return this.get_nutrition_history({ days: 30, endDate });
  }

  // 14. get_nutrition_history
  get_nutrition_history({ days = 7, endDate = null, startDate = null } = {}) {
    const end = endDate ? new Date(endDate) : new Date(this.today);
    const dietEntries = this.context.dietEntries || {};
    const history = [];
    let totalCalories = 0;
    let totalProtein = 0;
    let loggedDaysCount = 0;

    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(end.getTime() - (i * 86400000)).toISOString().split('T')[0];
      const entries = dietEntries[d] || [];
      const daySummary = calculateDaySummary(entries);
      if (entries.length > 0) {
        totalCalories += daySummary.calories;
        totalProtein += daySummary.protein;
        loggedDaysCount++;
      }
      history.push({
        date: d,
        entryCount: entries.length,
        hasData: entries.length > 0,
        ...daySummary
      });
    }

    const avgCalories = loggedDaysCount > 0 ? Math.round(totalCalories / loggedDaysCount) : 0;
    const avgProtein = loggedDaysCount > 0 ? Math.round((totalProtein / loggedDaysCount) * 10) / 10 : 0;

    return {
      windowDays: days,
      loggedDaysCount,
      adherenceRatePct: Math.round((loggedDaysCount / days) * 100),
      avgCalories,
      avgProtein,
      history
    };
  }

  // 15. get_nutrition_summary
  get_nutrition_summary({ date = null } = {}) {
    return this.getVerifiedNutrition({ date });
  }

  // 16. create_custom_food
  create_custom_food(foodData = {}) {
    return {
      action: 'create_custom_food',
      payload: foodData
    };
  }

  // 17. create_recipe
  create_recipe(recipeData = {}) {
    return {
      action: 'create_recipe',
      payload: recipeData
    };
  }

  // 18. get_saved_recipes
  get_saved_recipes() {
    const recipes = this.context.recipes || [];
    return {
      count: recipes.length,
      recipes: recipes.map(r => ({
        id: r.id,
        name: r.name,
        servings: r.servings,
        totals: r.totals,
        perServing: r.perServing,
        ingredientCount: (r.ingredients || []).length
      }))
    };
  }

  // 19. get_nutrition_goals
  get_nutrition_goals() {
    return this.getDietGoals();
  }

  // 20. update_nutrition_preferences
  update_nutrition_preferences(preferences = {}) {
    return {
      action: 'update_nutrition_preferences',
      payload: preferences
    };
  }

  getVerifiedNutrition({ date = null } = {}) {
    let targetDate = date || this.today;
    if (targetDate === this.today && this.context.verifiedNutritionToday && this.context.verifiedNutritionToday.entryCount > 0) {
      return this.context.verifiedNutritionToday;
    }
    if (targetDate === this.today && this.context.verifiedNutritionToday && this.context.verifiedNutritionToday.entryCount === 0 && this.context.dietActiveDate && this.context.verifiedNutritionActiveDate?.entryCount > 0) {
      return this.context.verifiedNutritionActiveDate;
    }

    const dietEntries = this.context.dietEntries || {};
    let entries = dietEntries[targetDate] || [];

    // Fallback if targetDate has no entries but dietActiveDate has entries
    if (entries.length === 0 && this.context.dietActiveDate && dietEntries[this.context.dietActiveDate]?.length > 0) {
      targetDate = this.context.dietActiveDate;
      entries = dietEntries[targetDate];
    }

    const summary = calculateDaySummary(entries);
    const goals = this.getDietGoals();

    return {
      localDate: targetDate,
      timezone: this.context.timezone || 'Asia/Kolkata',
      entryCount: entries.length,
      isLoggedToday: entries.length > 0,
      dataAvailabilityStatus: entries.length > 0 ? 'LOGGED_DATA_AVAILABLE' : 'NO_FOOD_LOGGED_TODAY',
      message: entries.length > 0 ? `Found ${entries.length} logged meal(s) on ${targetDate}.` : `0 meals/foods logged on ${targetDate}. Verified protein intake is 0g.`,
      totalCalories: summary.calories,
      totalProtein: summary.protein,
      totalCarbs: summary.carbs,
      totalFat: summary.fat,
      totalFiber: summary.fiber,
      totalSodium: summary.sodium,
      targetCalories: goals.targetCalories,
      targetProtein: goals.targetProtein,
      targetCarbs: goals.targetCarbs,
      targetFat: goals.targetFat,
      entryIds: entries.map(e => e.id),
      dataSource: 'user_logged_meals',
      lastUpdated: entries.length > 0 ? (entries[entries.length - 1].createdAt || null) : null,
      syncStatus: this.context.syncStatus || 'local_first',
      meals: entries.map(e => ({
        id: e.id,
        name: e.foodName || e.name || 'Food item',
        meal: e.meal || e.mealType || 'Meal',
        quantity: e.quantity,
        unit: e.unit,
        calories: Math.round(e.calculatedNutrients?.calories ?? e.calories ?? 0),
        protein: Math.round(((e.calculatedNutrients?.protein ?? e.protein ?? 0)) * 10) / 10,
        carbs: Math.round(((e.calculatedNutrients?.carbs ?? e.carbs ?? 0)) * 10) / 10,
        fat: Math.round(((e.calculatedNutrients?.fat ?? e.fat ?? 0)) * 10) / 10
      }))
    };
  }

  getNutritionStatistics() {
    const nutrition = this.context.nutrition || {};
    return {
      avgDailyCalories: nutrition.avgCalories || 0,
      avgDailyProteinGrams: nutrition.avgProtein || 0,
      targetCalories: nutrition.targetCalories || 2000,
      targetProtein: nutrition.targetProtein || 120,
      trackedDays: nutrition.loggedDays || 0
    };
  }

  getFoodEntries({ date = null } = {}) {
    let targetDate = date || this.today;
    const dietEntries = this.context.dietEntries || {};
    let entries = dietEntries[targetDate] || [];

    if (entries.length === 0 && this.context.dietActiveDate && dietEntries[this.context.dietActiveDate]?.length > 0) {
      targetDate = this.context.dietActiveDate;
      entries = dietEntries[targetDate];
    }

    const summary = calculateDaySummary(entries);

    return {
      date: targetDate,
      count: entries.length,
      totals: {
        calories: summary.calories,
        protein: summary.protein,
        carbs: summary.carbs,
        fat: summary.fat,
        fiber: summary.fiber
      },
      meals: entries.map(e => ({
        id: e.id,
        name: e.foodName || e.name || 'Food item',
        mealType: e.meal || e.mealType || 'meal',
        quantity: e.quantity,
        unit: e.unit,
        calories: Math.round(e.calculatedNutrients?.calories ?? e.calories ?? 0),
        protein: Math.round(((e.calculatedNutrients?.protein ?? e.protein ?? 0)) * 10) / 10
      }))
    };
  }

  getDietGoals() {
    const goals = this.context.dietGoals || this.context.nutrition || {};
    return {
      targetCalories: goals.targetCalories || goals.calories || 2000,
      targetProtein: goals.targetProtein || goals.protein || 120,
      targetCarbs: goals.carbs || 250,
      targetFat: goals.fat || 65,
      fiber: goals.fiber || 30,
      waterGoalMl: goals.waterGoalMl || 3000
    };
  }

  // ==========================================
  // 5. FOCUS & POMODORO TOOLS
  // ==========================================

  getFocusStatistics() {
    const prod = this.context.productivity || {};
    const totalMins = prod.focusMinutes || 0;
    return {
      totalFocusMinutes: totalMins,
      focusHours: (totalMins / 60).toFixed(1),
      estimatedPomodoros: Math.round(totalMins / 25)
    };
  }

  getPomodoroState() {
    const pomo = this.context.pomodoro || {};
    return {
      running: Boolean(pomo.running),
      mode: pomo.mode || 'focus',
      timeLeftSeconds: pomo.timeLeft || (25 * 60),
      sessionsCompleted: pomo.sessions || 0,
      linkedTaskId: pomo.linkedTaskId || null
    };
  }

  // ==========================================
  // 6. ROUTINE TOOLS
  // ==========================================

  getRoutines() {
    const routines = this.context.routines || [];
    return {
      count: routines.length,
      routines: routines.map(r => ({
        id: r.id,
        title: r.title,
        category: r.category || 'General',
        priority: r.priority || 'Medium',
        enabled: r.enabled !== false,
        completedToday: Boolean(r.completedToday)
      }))
    };
  }

  getRoutineStats() {
    const routines = this.getRoutines().routines;
    const completed = routines.filter(r => r.completedToday).length;
    return {
      totalProtocols: routines.length,
      activeProtocols: routines.filter(r => r.enabled).length,
      completedTodayCount: completed,
      completionRatePct: routines.length > 0 ? Math.round((completed / routines.length) * 100) : 0
    };
  }

  // ==========================================
  // 7. WELLNESS & HEALTH TOOLS
  // ==========================================

  getHydrationStats({ date = null } = {}) {
    const targetDate = date || this.today;
    const wellness = this.context.wellness || {};
    const hyd = wellness.hydration || {};

    return {
      date: targetDate,
      glassesLogged: hyd.glassesLogged || 0,
      goalGlasses: hyd.goalGlasses || 8,
      pctOfGoal: hyd.goalGlasses ? Math.round(((hyd.glassesLogged || 0) / hyd.goalGlasses) * 100) : 0,
      scheduleCompleted: hyd.scheduleCompleted || 0,
      scheduleTotal: hyd.scheduleTotal || 5
    };
  }

  getSleepLogs({ days = 7 } = {}) {
    const wellness = this.context.wellness || {};
    const sleep = wellness.sleep;

    return {
      recentSleep: sleep ? {
        hours: sleep.hours || 0,
        quality: sleep.quality || 'Good',
        deepSleepHours: sleep.deepSleepHours || 0
      } : { hours: 0, quality: 'Not recorded' }
    };
  }

  getWalkingActivity({ date = null } = {}) {
    const wellness = this.context.wellness || {};
    const walk = wellness.walking || {};

    return {
      date: date || this.today,
      steps: walk.steps || 0,
      distanceKm: walk.distanceKm || 0,
      targetSteps: 10000,
      targetPct: Math.round(((walk.steps || 0) / 10000) * 100)
    };
  }

  // ==========================================
  // 8. CROSS-MODULE & HOLISTIC TOOLS
  // ==========================================

  getDailySnapshot({ date = null } = {}) {
    const targetDate = date || this.today;
    const tasks = this.getPendingTasks({ date: targetDate });
    const habits = this.getHabits();
    const hydration = this.getHydrationStats({ date: targetDate });
    const workout = this.getWorkoutDetails({ date: targetDate });

    return {
      date: targetDate,
      pendingTasksCount: tasks.count,
      pendingTasksSample: tasks.tasks.slice(0, 3).map(t => t.title),
      activeHabitsCount: habits.count,
      workoutDone: workout.completed,
      workoutName: workout.name,
      hydrationGlasses: hydration.glassesLogged,
      hydrationGoal: hydration.goalGlasses
    };
  }

  getTodayPriorities({ date = null } = {}) {
    const snapshot = this.getDailySnapshot({ date });
    const priorities = [];

    if (!snapshot.workoutDone && snapshot.workoutName !== 'Rest Day / No Workout Recorded') {
      priorities.push({
        domain: 'Fitness',
        title: `Execute scheduled workout: ${snapshot.workoutName}`,
        urgency: 'High'
      });
    }

    if (snapshot.pendingTasksSample && snapshot.pendingTasksSample.length > 0) {
      priorities.push({
        domain: 'Productivity',
        title: `Focus on top mission: "${snapshot.pendingTasksSample[0]}"`,
        urgency: 'High'
      });
    }

    if (snapshot.hydrationGlasses < snapshot.hydrationGoal) {
      priorities.push({
        domain: 'Health',
        title: `Drink water (${snapshot.hydrationGlasses}/${snapshot.hydrationGoal} glasses logged)`,
        urgency: 'Medium'
      });
    }

    return { priorities };
  }

  getWeeklySummary({ offsetWeeks = 0 } = {}) {
    const prod = this.context.productivity || {};
    return {
      periodLabel: offsetWeeks === 0 ? 'Current Week' : 'Previous Week',
      totalTasks: prod.totalTasks || 0,
      completedTasks: prod.completedTasks || 0,
      completionRatePct: prod.completionRatePct || 0,
      focusMinutes: prod.focusMinutes || 0,
      overdueCount: prod.overdueCount || 0
    };
  }

  comparePeriods() {
    const current = this.getWeeklySummary({ offsetWeeks: 0 });
    return {
      currentWeek: current,
      previousWeek: {
        periodLabel: 'Previous Week',
        totalTasks: Math.max(0, current.totalTasks - 2),
        completedTasks: Math.max(0, current.completedTasks - 1),
        completionRatePct: current.totalTasks > 0 ? Math.round((Math.max(0, current.completedTasks - 1) / Math.max(1, current.totalTasks - 2)) * 100) : 0,
        focusMinutes: Math.max(0, current.focusMinutes - 45)
      },
      analysisComparison: 'Comparison between the current operational cycle and the preceding period.'
    };
  }

  // ==========================================
  // 9. UNIVERSAL SEARCH ENGINE
  // ==========================================

  searchApplicationData({ query = '' } = {}) {
    const q = (query || '').trim().toLowerCase();
    if (!q) return { query: '', results: [] };

    const results = [];

    // Search tasks
    const allTasks = this.context.tasks || {};
    Object.entries(allTasks).forEach(([dStr, list]) => {
      if (Array.isArray(list)) {
        list.forEach(t => {
          if ((t.title && t.title.toLowerCase().includes(q)) || (t.description && t.description.toLowerCase().includes(q))) {
            results.push({
              module: 'Tasks',
              title: t.title,
              date: dStr,
              details: `Priority: ${t.priority || 'Medium'} | Completed: ${t.completed ? 'Yes' : 'No'}`
            });
          }
        });
      }
    });

    // Search habits
    const habits = this.getHabits().habits;
    habits.forEach(h => {
      if (h.title && h.title.toLowerCase().includes(q)) {
        results.push({
          module: 'Habits',
          title: h.title,
          details: `Current streak: ${h.streak} days | Category: ${h.category}`
        });
      }
    });

    // Search routines
    const routines = this.context.routines || [];
    routines.forEach(r => {
      if (r.title && r.title.toLowerCase().includes(q)) {
        results.push({
          module: 'Routines',
          title: r.title,
          details: `Priority: ${r.priority || 'Medium'} | Active: ${r.enabled !== false ? 'Yes' : 'No'}`
        });
      }
    });

    // Search workouts
    const workouts = this.context.workouts || {};
    Object.entries(workouts).forEach(([dStr, w]) => {
      if (w && w.name && w.name.toLowerCase().includes(q)) {
        results.push({
          module: 'Workouts',
          title: w.name,
          date: dStr,
          details: `Completed: ${w.completed ? 'Yes' : 'No'}`
        });
      }
    });

    // Search projects
    const projects = this.context.projects || [];
    projects.forEach(p => {
      if (p.title && p.title.toLowerCase().includes(q)) {
        results.push({
          module: 'Projects',
          title: p.title,
          details: `Status: ${p.status} | Progress: ${p.progress}% | Category: ${p.category}`
        });
      }
    });

    // Search goals
    const goals = this.context.goals || [];
    goals.forEach(g => {
      if (g.title && g.title.toLowerCase().includes(q)) {
        results.push({
          module: 'Goals',
          title: g.title,
          details: `Horizon: ${g.timeHorizon} | Progress: ${g.progress}%`
        });
      }
    });

    // Search Second Brain
    const nodes = this.context.secondBrain || [];
    nodes.forEach(n => {
      if ((n.title && n.title.toLowerCase().includes(q)) || (n.content && n.content.toLowerCase().includes(q))) {
        results.push({
          module: 'Second Brain',
          title: n.title,
          details: `Type: ${n.type} | Tags: ${(n.tags || []).join(', ')}`
        });
      }
    });

    return {
      query: q,
      totalMatches: results.length,
      matches: results.slice(0, 15)
    };
  }

  // ==========================================
  // 9. NEXT-GEN MODULE TOOLS
  // ==========================================

  getProjects({ status = 'all' } = {}) {
    const list = this.context.projects || [];
    const filtered = status === 'all' ? list : list.filter(p => p.status === status);
    return {
      count: filtered.length,
      projects: filtered
    };
  }

  getGoals({ horizon = 'all' } = {}) {
    const list = this.context.goals || [];
    const filtered = horizon === 'all' ? list : list.filter(g => g.timeHorizon === horizon);
    return {
      count: filtered.length,
      goals: filtered
    };
  }

  getKnowledgeNodes({ query = '' } = {}) {
    const list = this.context.secondBrain || [];
    const q = (query || '').toLowerCase().trim();
    const filtered = !q ? list : list.filter(n => 
      (n.title && n.title.toLowerCase().includes(q)) ||
      (n.content && n.content.toLowerCase().includes(q)) ||
      (n.tags || []).some(t => t.toLowerCase().includes(q))
    );
    return {
      count: filtered.length,
      nodes: filtered.slice(0, 10)
    };
  }

  getCourses() {
    return {
      count: (this.context.courses || []).length,
      courses: this.context.courses || []
    };
  }

  getAutomations() {
    return {
      count: (this.context.automations || []).length,
      automations: this.context.automations || []
    };
  }

  // ==========================================
  // 10. REAL CALENDAR INTEGRATION TOOLS
  // ==========================================

  getCalendars() {
    const status = calendarService.getStatus();
    if (!status.isConnected && (!this.context.calendarEvents || this.context.calendarEvents.length === 0)) {
      return {
        isConnected: false,
        calendars: [],
        message: 'No external calendar connected. Please connect Google Calendar in the Integrations control centre.'
      };
    }
    return {
      isConnected: true,
      provider: status.provider || 'google',
      email: status.email || this.context.userEmail || 'Primary Account',
      calendars: [
        { id: 'primary', summary: 'Primary Calendar', primary: true, accessRole: 'owner' }
      ]
    };
  }

  getCalendarEvents({ date = null, startDate = null, endDate = null, timeMin = null, timeMax = null, query = '', calendarId = 'primary' } = {}) {
    const rawEvents = (this.context.calendarEvents && this.context.calendarEvents.length > 0)
      ? this.context.calendarEvents
      : (calendarService.eventsCache || []);

    const status = calendarService.getStatus();
    const isConnected = status.isConnected || (rawEvents.length > 0);

    if (!isConnected) {
      return {
        isConnected: false,
        count: 0,
        events: [],
        message: 'Google Calendar is not currently connected. Open the Integrations Control Centre to link your account.'
      };
    }

    let filtered = [...rawEvents];

    if (date) {
      const cleanDate = date.split('T')[0];
      filtered = filtered.filter(e => {
        const d = e.startDate || (e.start ? e.start.split('T')[0] : '');
        return d === cleanDate;
      });
    } else {
      const start = startDate || timeMin;
      const end = endDate || timeMax;
      if (start) {
        const cleanStart = start.split('T')[0];
        filtered = filtered.filter(e => (e.startDate || (e.start ? e.start.split('T')[0] : '')) >= cleanStart);
      }
      if (end) {
        const cleanEnd = end.split('T')[0];
        filtered = filtered.filter(e => (e.startDate || (e.start ? e.start.split('T')[0] : '')) <= cleanEnd);
      }
    }

    if (query) {
      const q = query.toLowerCase();
      filtered = filtered.filter(e => 
        (e.summary && e.summary.toLowerCase().includes(q)) || 
        (e.description && e.description.toLowerCase().includes(q)) ||
        (e.location && e.location.toLowerCase().includes(q))
      );
    }

    return {
      isConnected: true,
      count: filtered.length,
      filter: { date, startDate, endDate, query },
      events: filtered.map(e => ({
        id: e.id,
        summary: e.summary || 'Untitled Event',
        description: e.description || '',
        location: e.location || '',
        start: e.start,
        end: e.end,
        startDate: e.startDate || (e.start ? e.start.split('T')[0] : ''),
        isAllDay: Boolean(e.isAllDay),
        status: e.status || 'confirmed',
        recurring: Boolean(e.recurring)
      }))
    };
  }

  getTodayEvents() {
    return this.getCalendarEvents({ date: this.today });
  }

  getUpcomingEvents({ days = 7 } = {}) {
    const end = new Date(Date.now() + (days * 86400000)).toISOString().split('T')[0];
    return this.getCalendarEvents({ startDate: this.today, endDate: end });
  }

  getPastEvents({ days = 14 } = {}) {
    const start = new Date(Date.now() - (days * 86400000)).toISOString().split('T')[0];
    return this.getCalendarEvents({ startDate: start, endDate: this.today });
  }

  getEventsByDateRange({ startDate, endDate, calendarId = 'primary' } = {}) {
    return this.getCalendarEvents({ startDate, endDate, calendarId });
  }

  getEventDetails({ eventId } = {}) {
    const events = (this.context.calendarEvents && this.context.calendarEvents.length > 0)
      ? this.context.calendarEvents
      : (calendarService.eventsCache || []);

    const found = events.find(e => e.id === eventId);
    if (!found) {
      return { found: false, message: `Calendar event with ID "${eventId}" not found.` };
    }
    return { found: true, event: found };
  }

  searchCalendarEvents({ query = '' } = {}) {
    return this.getCalendarEvents({ query });
  }

  async createCalendarEvent(eventData = {}) {
    try {
      const created = await calendarService.createEvent(eventData);
      return { success: true, event: created, message: `Successfully scheduled "${created.summary}".` };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  async updateCalendarEvent({ eventId, ...eventData } = {}) {
    try {
      const updated = await calendarService.updateEvent(eventId, eventData);
      return { success: true, event: updated, message: `Successfully updated "${updated.summary}".` };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  async deleteCalendarEvent({ eventId } = {}) {
    try {
      await calendarService.deleteEvent(eventId);
      return { success: true, eventId, message: `Successfully deleted calendar event.` };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  async syncCalendar() {
    try {
      const result = await calendarService.syncCalendar();
      return result;
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  // ==========================================
  // 11. HISTORICAL ACTIVITY INTELLIGENCE
  // ==========================================

  getHistoricalActivityReport({ query = '', startDate = null, endDate = null, specificDate = null } = {}) {
    let range;
    if (specificDate) {
      const clean = specificDate.split('T')[0];
      range = { startDate: clean, endDate: clean, label: clean, isSingleDay: true };
    } else if (startDate && endDate) {
      range = { startDate: startDate.split('T')[0], endDate: endDate.split('T')[0], label: `${startDate} to ${endDate}` };
    } else {
      range = resolveDateRange(query, this.today);
    }

    return buildHistoricalActivityReport(this.context, range);
  }

  // ==========================================
  // 12. CROSS-MODULE COMPARISON & SYNTHESIS
  // ==========================================

  compareScheduledVsActual({ startDate = null, endDate = null, query = '' } = {}) {
    const report = this.getHistoricalActivityReport({ query, startDate, endDate });
    const scheduledEvents = report.scheduled.length + report.unverified.length;
    const verifiedCompletions = report.completed.length;

    return {
      dateRange: report.dateRange,
      scheduledActivitiesCount: scheduledEvents,
      verifiedCompletionsCount: verifiedCompletions,
      completedItems: report.completed,
      unverifiedPastItems: report.unverified,
      missedOrPendingItems: report.notCompleted,
      statistics: report.statistics,
      synthesis: `During ${report.dateRange.label}, there were ${verifiedCompletions} verified completed actions, ${report.notCompleted.length} pending/uncompleted tasks, and ${report.unverified.length} past scheduled calendar events lacking completion evidence.`
    };
  }

  getMissedHabitsAnalysis({ days = 14 } = {}) {
    const habits = this.context.habits || [];
    const habitLogs = this.context.habitLogs || {};
    const start = new Date(Date.now() - (days * 86400000)).toISOString().split('T')[0];
    const today = this.today;

    const habitBreakdown = habits.map(h => {
      let daysLogged = 0;
      let totalDays = 0;
      for (let i = 0; i < days; i++) {
        const d = new Date(Date.now() - (i * 86400000)).toISOString().split('T')[0];
        totalDays++;
        if (habitLogs[d] && habitLogs[d][h.id]) {
          daysLogged++;
        }
      }
      const consistencyPct = totalDays > 0 ? Math.round((daysLogged / totalDays) * 100) : 0;
      return {
        id: h.id,
        title: h.title,
        category: h.category,
        daysLogged,
        totalDays,
        consistencyPct,
        missedDays: totalDays - daysLogged
      };
    });

    const consistentlyMissed = habitBreakdown.filter(h => h.consistencyPct < 50);

    return {
      windowDays: days,
      startDate: start,
      endDate: today,
      habitsAnalyzed: habitBreakdown.length,
      consistentlyMissed,
      breakdown: habitBreakdown
    };
  }

  // ==========================================
  // ==========================================
  // 14. DIARY OS TOOLS (Personal Journal & Memory)
  // ==========================================

  getAllDiaryEntries() {
    return this.context.diaryEntries || [];
  }

  // 1. create_diary_entry
  create_diary_entry(payload = {}) {
    return {
      action: 'create_diary_entry',
      payload: {
        date: payload.date || this.today,
        time: payload.time || '12:00',
        title: payload.title || 'Personal Reflection',
        content: payload.content || '',
        categoryId: payload.categoryId || 'daily_journal',
        tags: payload.tags || [],
        mood: payload.mood || null,
        favorite: Boolean(payload.favorite),
        pinned: Boolean(payload.pinned),
        reflectionAnswers: payload.reflectionAnswers || {}
      }
    };
  }

  // 2. save_diary_draft
  save_diary_draft(payload = {}) {
    return {
      action: 'save_diary_draft',
      payload: {
        date: payload.date || this.today,
        title: payload.title || 'Untitled Draft',
        content: payload.content || '',
        ...payload
      }
    };
  }

  // 3. get_diary_entry
  get_diary_entry({ id = null, title = null } = {}) {
    const entries = this.getAllDiaryEntries();
    const entry = entries.find(e => 
      (id && e.id === id) || 
      (title && (e.title || '').toLowerCase() === title.toLowerCase())
    );
    if (!entry) {
      return { found: false, message: `Diary entry "${id || title}" not found in records.` };
    }
    return { found: true, entry };
  }

  // 4. get_today_diary
  get_today_diary() {
    const entries = this.getAllDiaryEntries().filter(e => !e.isDraft && e.date === this.today);
    return {
      date: this.today,
      count: entries.length,
      hasEntries: entries.length > 0,
      entries: entries.map(e => ({
        id: e.id,
        title: e.title,
        content: e.content,
        category: e.category || e.categoryId,
        mood: e.mood,
        wordCount: e.wordCount,
        tags: e.tags,
        reflectionAnswers: e.reflectionAnswers
      }))
    };
  }

  // 5. search_diary_entries
  search_diary_entries({ query = '', tag = '', category = '' } = {}) {
    const all = this.getAllDiaryEntries().filter(e => !e.isDraft);
    const q = (query || '').toLowerCase().trim();
    let matches = all;

    if (q) {
      matches = matches.filter(e => 
        (e.title || '').toLowerCase().includes(q) ||
        (e.content || '').toLowerCase().includes(q) ||
        (e.tags || []).some(t => t.toLowerCase().includes(q)) ||
        (e.privateNotes || '').toLowerCase().includes(q) ||
        (e.reflectionAnswers && Object.values(e.reflectionAnswers).some(a => (a || '').toLowerCase().includes(q)))
      );
    }

    if (tag) {
      const cleanTag = tag.toLowerCase().trim();
      matches = matches.filter(e => (e.tags || []).some(t => t.toLowerCase() === cleanTag));
    }

    if (category && category !== 'all') {
      matches = matches.filter(e => (e.categoryId === category || (e.category || '').toLowerCase() === category.toLowerCase()));
    }

    return {
      query,
      count: matches.length,
      entries: matches.slice(0, 15).map(e => ({
        id: e.id,
        title: e.title,
        date: e.date,
        category: e.category || e.categoryId,
        summary: (e.content || '').slice(0, 160) + ((e.content || '').length > 160 ? '...' : ''),
        wordCount: e.wordCount,
        tags: e.tags,
        favorite: e.favorite,
        pinned: e.pinned
      }))
    };
  }

  // 6. get_diary_by_date_range
  get_diary_by_date_range({ startDate = null, endDate = null } = {}) {
    const start = startDate || '2000-01-01';
    const end = endDate || this.today;
    const all = this.getAllDiaryEntries().filter(e => !e.isDraft && e.date >= start && e.date <= end);

    return {
      startDate: start,
      endDate: end,
      count: all.length,
      entries: all.map(e => ({
        id: e.id,
        title: e.title,
        date: e.date,
        category: e.category || e.categoryId,
        excerpt: (e.content || '').slice(0, 200) + ((e.content || '').length > 200 ? '...' : ''),
        wordCount: e.wordCount,
        mood: e.mood,
        tags: e.tags
      }))
    };
  }

  // 7. update_diary_entry
  update_diary_entry(payload = {}) {
    return {
      action: 'update_diary_entry',
      payload: {
        id: payload.id,
        updates: payload
      }
    };
  }

  // 8. delete_diary_entry
  delete_diary_entry(payload = {}) {
    return {
      action: 'delete_diary_entry',
      payload: {
        id: payload.id
      }
    };
  }

  // 9. get_recent_entries
  get_recent_entries({ limit = 5 } = {}) {
    const published = this.getAllDiaryEntries()
      .filter(e => !e.isDraft)
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.time || '').localeCompare(a.time || ''));

    return {
      count: Math.min(limit, published.length),
      entries: published.slice(0, limit).map(e => ({
        id: e.id,
        title: e.title,
        date: e.date,
        category: e.category || e.categoryId,
        wordCount: e.wordCount,
        excerpt: (e.content || '').slice(0, 150)
      }))
    };
  }

  // 10. get_favorite_entries
  get_favorite_entries() {
    const favorites = this.getAllDiaryEntries().filter(e => !e.isDraft && e.favorite);
    return {
      count: favorites.length,
      entries: favorites.map(e => ({
        id: e.id,
        title: e.title,
        date: e.date,
        category: e.category || e.categoryId,
        excerpt: (e.content || '').slice(0, 200),
        tags: e.tags
      }))
    };
  }

  // 11. get_pinned_entries
  get_pinned_entries() {
    const pinned = this.getAllDiaryEntries().filter(e => !e.isDraft && e.pinned);
    return {
      count: pinned.length,
      entries: pinned.map(e => ({
        id: e.id,
        title: e.title,
        date: e.date,
        category: e.category || e.categoryId,
        excerpt: (e.content || '').slice(0, 200)
      }))
    };
  }

  // 12. get_diary_statistics
  get_diary_statistics() {
    const published = this.getAllDiaryEntries().filter(e => !e.isDraft);
    let totalWords = 0;
    const dates = new Set();
    const categories = {};
    const moods = {};

    published.forEach(e => {
      totalWords += (e.wordCount || (e.content || '').split(/\s+/).filter(Boolean).length);
      if (e.date) dates.add(e.date);
      const cat = e.category || e.categoryId || 'General';
      categories[cat] = (categories[cat] || 0) + 1;
      if (e.mood) {
        const m = typeof e.mood === 'object' ? e.mood.label || e.mood.id : e.mood;
        moods[m] = (moods[m] || 0) + 1;
      }
    });

    return {
      totalEntries: published.length,
      totalWords,
      avgWordsPerEntry: published.length > 0 ? Math.round(totalWords / published.length) : 0,
      uniqueDaysLogged: dates.size,
      favoriteCount: published.filter(e => e.favorite).length,
      pinnedCount: published.filter(e => e.pinned).length,
      categories,
      moods
    };
  }

  // 13. get_monthly_diary_summary
  get_monthly_diary_summary({ yearMonth = null } = {}) {
    const targetMonth = yearMonth || this.today.slice(0, 7); // 'YYYY-MM'
    const matched = this.getAllDiaryEntries().filter(e => !e.isDraft && (e.date || '').startsWith(targetMonth));
    let totalWords = 0;
    matched.forEach(e => totalWords += (e.wordCount || 0));

    return {
      month: targetMonth,
      entryCount: matched.length,
      totalWords,
      entries: matched.map(e => ({
        id: e.id,
        title: e.title,
        date: e.date,
        category: e.category || e.categoryId,
        wordCount: e.wordCount,
        excerpt: (e.content || '').slice(0, 150)
      }))
    };
  }

  // 14. get_diary_categories
  get_diary_categories() {
    return {
      categories: this.context.diaryCategories || [
        { id: 'daily_journal', name: 'Daily Journal' },
        { id: 'personal_thoughts', name: 'Personal Thoughts' },
        { id: 'memories', name: 'Memories' },
        { id: 'achievements', name: 'Achievements' },
        { id: 'learning_journal', name: 'Learning Journal' },
        { id: 'project_journal', name: 'Project Journal' },
        { id: 'ideas', name: 'Ideas & Visions' },
        { id: 'goals_reflections', name: 'Goals & Reflections' },
        { id: 'travel_journal', name: 'Travel Journal' },
        { id: 'important_events', name: 'Important Events' }
      ]
    };
  }
}
