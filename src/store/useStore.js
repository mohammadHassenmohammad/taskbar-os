import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';
import { v4 as uuidv4 } from 'uuid';
import { format, differenceInDays, parseISO, subDays } from 'date-fns';
import { toast } from 'react-hot-toast';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  sendPasswordResetEmail,
  updatePassword
} from "firebase/auth";
import { 
  doc, 
  setDoc, 
  getDoc, 
  updateDoc
} from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import { playNotificationSound } from "../lib/audio";
import { NotificationService } from "../lib/notifications";
import { calculateEntryNutrients } from "../lib/nutritionEngine";
import { 
  getDailySnapshot, 
  getTodayPriorities, 
  getNextAction, 
  generateCrossModuleInsights, 
  getGlobalConsistencyStreaks, 
  calculateCorrelationData 
} from "../lib/intelligenceEngine";
import { 
  calculateLevelInfo, 
  processXpAward,
  processXpReversal,
  reconcileLifetimeXp,
  getActiveSourceIdsByPrefix
} from "../lib/xpService";
import { 
  estimateStrengthWorkoutCalories
} from "../lib/calorieBurnService";
import { 
  calculateWalkingFromSteps, 
  calculateWalkingFromDistance, 
  calculateWalkingFromDuration, 
  deduplicateWalkingActivity 
} from "../lib/activityCalculationService";
import { 
  detectPersonalRecords
} from "../lib/workoutProgressService";
import {
  DEFAULT_DIARY_CATEGORIES,
  DEFAULT_REFLECTION_PROMPTS,
  calculateTextMetrics
} from "../lib/diaryService";
import { 
  checkAndUnlockAchievements
} from "../lib/achievementService";

export const today = () => format(new Date(), 'yyyy-MM-dd');

let syncTimeout = null;
const cancelPendingSync = () => {
  if (syncTimeout) {
    clearTimeout(syncTimeout);
    syncTimeout = null;
  }
};

const createFreshGamification = () => ({
  xp: 0,
  level: 1,
  rank: 'Recruit',
  streak: 0,
  lastActiveDate: null,
  achievements: [],
  gymStreak: 0,
  lastGymDate: null,
  xpTransactions: [],
});

const ensureGamification = (s) => {
  if (!s.gamification || typeof s.gamification !== 'object') {
    s.gamification = createFreshGamification();
  }
  if (!Array.isArray(s.gamification.xpTransactions)) {
    s.gamification.xpTransactions = [];
  }
  if (!Array.isArray(s.gamification.achievements)) {
    s.gamification.achievements = [];
  }
  if (!Array.isArray(s.achievements)) {
    s.achievements = [];
  }
  return s.gamification;
};

const syncGamificationMeta = (s) => {
  const g = ensureGamification(s);
  g.xp = Math.max(0, Math.round(Number(g.xp) || 0));
  const lvlInfo = calculateLevelInfo(g.xp);
  g.level = lvlInfo.level;
  g.rank = lvlInfo.rank;
  return lvlInfo;
};

const reconcileStateGamification = (s) => {
  const g = ensureGamification(s);
  if (g.xpTransactions.length > 0) {
    const res = reconcileLifetimeXp(g.xp, g.xpTransactions);
    g.xp = res.finalXp;
  }
  return syncGamificationMeta(s);
};

const reverseXpBySourceId = (s, sourceId, reason = 'Action Reversed') => {
  const g = ensureGamification(s);
  const rev = processXpReversal(g.xpTransactions, sourceId, reason);
  if (rev.allowed && rev.transaction) {
    g.xpTransactions.unshift(rev.transaction);
    g.xp = Math.max(0, (Number(g.xp) || 0) - rev.amount);
    syncGamificationMeta(s);
  }
  return rev;
};

const pushUniqueAchievement = (s, achObj) => {
  const g = ensureGamification(s);
  if (!achObj || !achObj.id) return false;
  const hasTop = s.achievements.some((a) => (typeof a === 'string' ? a : a?.id) === achObj.id);
  const hasNested = g.achievements.some((a) => (typeof a === 'string' ? a : a?.id) === achObj.id);
  if (!hasTop) s.achievements.unshift(achObj);
  if (!hasNested) g.achievements.unshift(achObj);
  return !hasTop && !hasNested;
};

const syncAchievementsCollections = (s) => {
  const g = ensureGamification(s);
  const seen = new Set();
  const merged = [];
  [...g.achievements, ...s.achievements].forEach((a) => {
    const id = typeof a === 'string' ? a : a?.id;
    if (!id || seen.has(id)) return;
    seen.add(id);
    merged.push(a);
  });
  s.achievements = merged;
  g.achievements = merged.map((a) => a);
};

const resetUserDataToFresh = (s) => {
  Object.assign(s, {
    ...defaultState,
    gamification: createFreshGamification(),
    tasks: {},
    submittedDays: {},
    analytics: {},
    walkingLogs: {},
    journal: {},
    routines: [],
    appliedRoutines: {},
    dismissedRoutines: {},
    waterLogs: {},
    waterCompletions: {},
    moodLogs: {},
    quickNotes: {},
    dailyFocus: {},
    missionNotes: {},
    workouts: {},
    exerciseLibrary: EXERCISE_LIBRARY_DEFAULT.map((ex) => ({ ...ex })),
    gymSchedule: JSON.parse(JSON.stringify(DEFAULT_SCHEDULE)),
    gymScheduleEnabled: true,
    gymProgramVersion: GYM_PROGRAM_VERSION,
    personalRecords: [],
    bodyMetrics: {},
    achievements: [],
    sleepLogs: {},
    sleepSession: null,
    isSleeping: false,
    energyLogs: {},
    dietEntries: {},
    customFoods: [],
    savedMeals: [],
    recipes: [],
    favoriteFoods: [],
    habits: [],
    habitLogs: {},
    projects: [],
    goals: [],
    secondBrain: [],
    jarvisLongTermMemory: [],
    courses: [],
    studySessions: [],
    diaryEntries: [],
    diaryDraft: null,
    calendarEvents: [],
    toolExecutionHistory: [],
    activeTimer: null,
    lastSyncTimestamp: null,
    pendingSync: false,
    syncError: null,
    pomodoro: {
      running: false,
      mode: 'focus',
      timeLeft: 25 * 60,
      totalDuration: 25 * 60,
      targetEndTime: null,
      sessions: 0,
      linkedTaskId: null,
      history: [],
      totalFocusSeconds: 0,
    },
  });
};

const INITIAL_WATER_SCHEDULE = [
  { id: 'w1', time: '08:00 AM', amount: '500ml' },
  { id: 'w2', time: '11:00 AM', amount: '500ml' },
  { id: 'w3', time: '02:00 PM', amount: '500ml' },
  { id: 'w4', time: '05:00 PM', amount: '500ml' },
  { id: 'w5', time: '08:00 PM', amount: '500ml' },
];

export const CATEGORIES = ['Work', 'Personal', 'Health', 'Learning', 'Creative', 'Social', 'Finance', 'Other'];
export const PRIORITY_XP = { Low: 10, Medium: 25, High: 50 };
export const MUSCLE_GROUPS = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Core', 'Cardio', 'Full Body'];
export const NOTIFICATION_SOUNDS = ['Default Pulse', 'Neural Ping', 'Digital Alert', 'Success Chime', 'Ambient Bell'];
export const GYM_PROGRAM_VERSION = 'thor_vol2_v2';

const OLD_SCHEDULE_NAMES = new Set([
  'Chest + Abs (Strength)',
  'Legs + Abs (Power)',
  'Back + Core (Pull-Up Day 1)',
  'Shoulders + Abs (Volume)',
  'Arms + Core (Detail)',
  'Full Body + Pull-Up Volume (Day 2)',
  'Active Rest / Recovery',
]);

function hasLegacySchedule(scheduleObj) {
  if (!scheduleObj || typeof scheduleObj !== 'object') return true;
  const days = Object.values(scheduleObj);
  if (days.length === 0) return true;
  return days.some((d) => !d || OLD_SCHEDULE_NAMES.has(d.name));
}

function workoutHasCompletedSets(w) {
  return Boolean(w && Array.isArray(w.exercises) && w.exercises.some(ex => Array.isArray(ex.sets) && ex.sets.some(st => st.completed)));
}

function buildWorkoutFromSchedule(date, sched) {
  return {
    id: uuidv4(),
    date,
    name: sched.name,
    tag: sched.tag || '',
    completed: false,
    exercises: sched.exercises.map(ex => ({
      ...ex,
      id: uuidv4(),
      sets: Array.from({ length: parseInt(ex.targetSets) || 3 }).map(() => ({
        id: uuidv4(),
        weight: '',
        reps: ex.targetReps,
        completed: false,
      })),
    })),
  };
}

function upgradeStaleWorkoutsInState(workoutsObj, schedule) {
  if (!workoutsObj || typeof workoutsObj !== 'object') return;
  const activeToday = today();
  for (const [dateKey, w] of Object.entries(workoutsObj)) {
    if (!w || w.completed || workoutHasCompletedSets(w)) continue;
    // Upgrade any unstarted workout from the old 30-day plan (today, past unstarted, or future)
    if (OLD_SCHEDULE_NAMES.has(w.name) || (dateKey >= activeToday && w.name !== schedule[new Date(dateKey + 'T12:00:00').getDay()]?.name && OLD_SCHEDULE_NAMES.has(w.name))) {
      const dow = new Date(dateKey + 'T12:00:00').getDay();
      const sched = schedule[dow];
      if (sched && sched.exercises?.length > 0) {
        workoutsObj[dateKey] = buildWorkoutFromSchedule(dateKey, sched);
      }
    }
  }
}

export const EXERCISE_LIBRARY_DEFAULT = [
  // ── Monday · Upper A (Push Power) ──
  { id: 'ex1', name: 'Barbell Floor Press', muscle: 'Chest', type: 'Repetition', equipment: '20 kg Bar (or 5 kg DBs + Band)', instructions: 'RPE 8 · 3s lower, 1s dead stop on floor, explode up cleanly. Warm up with 1 easy set first.', purpose: 'Horizontal pressing strength and mid/upper chest mass.' },
  { id: 'ex2', name: 'Decline Push-Ups (Feet Elevated)', muscle: 'Chest', type: 'Repetition', equipment: 'BW + Bed/Chair Edge (18–30 in)', instructions: 'Feet elevated, hands under shoulders, glutes locked (no hip sag), elbows at 45°, lower chest gently till nose nears floor, press up. Avoid sagging hips or craning chin.', purpose: 'Upper pectoralis shelf and anterior delt development.' },
  { id: 'ex3', name: 'Pike Push-Ups', muscle: 'Shoulders', type: 'Repetition', equipment: 'Bodyweight', instructions: 'Form an inverted V with hips high and heels raised. Lower crown of head slightly forward of fingertips (triangle path) and drive forcefully back up. Do not drop head straight between thumbs.', purpose: 'Broad anterior & lateral deltoid strength and width.' },
  { id: 'ex4', name: 'DB / Band Lateral Raises', muscle: 'Shoulders', type: 'Repetition', equipment: '2.5 kg DBs / Band', instructions: 'Slight forward lean, lift to shoulder height only, 2s slow controlled lower — zero shrugging.', purpose: 'Side-delt width for an athletic V-taper.' },
  { id: 'ex5', name: 'Band Chest Press', muscle: 'Chest', type: 'Repetition', equipment: 'Resistance Band', instructions: 'Superset A1 · Squeeze inner chest 1s at full reach; zero recoil snap.', purpose: 'Constant peak inner-chest tension.' },
  { id: 'ex6', name: 'Overhead DB Triceps Ext.', muscle: 'Arms', type: 'Repetition', equipment: '5 kg DB', instructions: 'Superset A2 · Keep elbows tucked narrow beside ears; deep controlled stretch.', purpose: 'Long-head triceps mass and lockout power.' },
  { id: 'ex7', name: 'Close-Grip Push-Up Finisher', muscle: 'Arms', type: 'Repetition', equipment: 'Bodyweight', instructions: 'Stop 1 clean rep before form breaks (AMRAP−1); keep wrists comfortable and elbows tucked.', purpose: 'Triceps and inner-chest metabolic finisher.' },

  // ── Tuesday · Lower A (Quads, Glutes & Core Rod Work) ──
  { id: 'ex8', name: 'Bulgarian Split Squats (Rear Foot Up)', muscle: 'Legs', type: 'Repetition', equipment: '2×5 kg DBs / 20 kg Bar', instructions: 'Rear laces rest softly on chair/bed; front foot far enough for vertical shin. Drop straight down & slightly back till rear knee hovers near floor. Drive hard through full front foot. Avoid tightrope stance or knee cave.', purpose: 'Unilateral quad & glute hypertrophy plus balance.' },
  { id: 'ex9', name: 'Front-Rack / Zercher 20 kg Squat', muscle: 'Legs', type: 'Repetition', equipment: '20 kg Bar / 2×5 kg DBs', instructions: 'Wrap a folded towel around the bar cradled snugly in elbow crooks (Zercher). Brace core tight, control depth, drive smoothly up.', purpose: 'Rack-free heavy quad, upper-back & core loading.' },
  { id: 'ex10', name: 'Deficit Reverse Lunges', muscle: 'Legs', type: 'Repetition', equipment: '2×5 kg DBs + Thick Book/Plate', instructions: 'Front foot elevated on thick book/plate for extra depth. Step back smoothly, drive through front heel.', purpose: 'Deep glute and quad stretch under tension.' },
  { id: 'ex11', name: 'Single-Leg Standing Calf Raises', muscle: 'Legs', type: 'Repetition', equipment: '5 kg DB + Step Edge', instructions: 'Full bottom stretch, 2s peak squeeze at top, zero bouncing.', purpose: 'Calf thickness and ankle stability.' },
  { id: 'ex12', name: 'Hanging Knee / Leg Raises', muscle: 'Core', type: 'Repetition', equipment: 'Pull-Up Rod', instructions: 'Superset A1 · Keep shoulders subtly active (not limp). Exhale & curl pelvis gently upward toward chest — not just swinging thighs. Lower slowly to kill sway before next rep.', purpose: 'Lower abs, pelvic control & grip endurance.' },
  { id: 'ex13', name: 'Forearm RKC Plank', muscle: 'Core', type: 'Timed', equipment: 'Bodyweight (Mat)', instructions: 'Superset A2 · Pull elbows hard toward toes, squeeze glutes & quads maximally for crisp full-body tension.', purpose: 'Maximum anterior core armor and lumbar bracing.' },

  // ── Wednesday · Upper B (V-Taper Back, Rear Delts & Biceps) ──
  { id: 'ex14', name: 'Strict Pull-Ups (or Chin-Ups)', muscle: 'Back', type: 'Repetition', equipment: 'Pull-Up Rod', instructions: 'Depress shoulder blades down first before bending elbows. Pull chest high toward bar (avoid reaching chin wildly upward). Lower smoothly over 3 full seconds to straight controlled hang. No kipping or cutting bottom stretch.', purpose: 'Warrior V-taper lat width and upper-body pulling power.' },
  { id: 'ex15', name: '20 kg Barbell Bent-Over Rows', muscle: 'Back', type: 'Repetition', equipment: '20 kg Bar', instructions: 'Hinge to ~40° flat back — zero lumbar rounding, core braced. Pull bar smoothly to lower ribs, pause 1s squeeze, 3s slow lower. Verify collars locked first. Avoid standing upright or heaving torso.', purpose: 'Lat, rhomboid & mid-trap thickness.' },
  { id: 'ex16', name: 'One-Arm DB Row (Heavy Strict Pause)', muscle: 'Back', type: 'Repetition', equipment: '5 kg DB + Band', instructions: 'Stand on resistance band & grip with DB for extra peak load — pull smoothly to hip pocket with strict pause.', purpose: 'Unilateral lat thickness and anti-rotation core work.' },
  { id: 'ex17', name: 'Resistance-Band Face Pulls', muscle: 'Shoulders', type: 'Repetition', equipment: 'Resistance Band (High Anchor)', instructions: 'Pull band toward forehead with thumbs pointing behind ears; hold 1.5s squeeze at peak.', purpose: 'Rear-delt cap, rotator cuff health & posture.' },
  { id: 'ex18', name: 'Barbell / Dual-DB Biceps Curl', muscle: 'Arms', type: 'Repetition', equipment: '20 kg Bar / 2×5 kg DBs', instructions: 'Superset A1 · Elbows pinned to ribs; strict upright torso — zero hip swing.', purpose: 'Peak biceps mass and controlled eccentric tension.' },
  { id: 'ex19', name: 'Hammer Curls', muscle: 'Arms', type: 'Repetition', equipment: '2×5 kg DBs', instructions: 'Superset A2 · Neutral grip, slow 3-sec descent.', purpose: 'Brachialis & forearm thickness.' },
  { id: 'ex20', name: 'Towel Dead Hang / Max Active Hang', muscle: 'Back', type: 'Timed', equipment: 'Pull-Up Rod + Towel', instructions: 'Drape towel over rod and hold for max clean duration with depressed shoulders.', purpose: 'Forearm crush grip and spinal decompression.' },

  // ── Thursday · Athletic Conditioning, Core & Mobility ──
  { id: 'ex21', name: 'High-Knee March / Fast Step Jacks', muscle: 'Cardio', type: 'Timed', equipment: 'Bodyweight', instructions: 'Circuit · Drive knees briskly, soft landings, athletic arm pump. 40s work / 20s rest.', purpose: 'Low-impact metabolic elevation & aerobic warmup.' },
  { id: 'ex22', name: 'Tempo Bodyweight Squats', muscle: 'Legs', type: 'Timed', equipment: 'Bodyweight', instructions: 'Circuit · Steady continuous rhythm — no lazy lockout. 40s work / 20s rest.', purpose: 'Quad conditioning and crisp squat patterning.' },
  { id: 'ex23', name: 'Mountain Climbers (Controlled)', muscle: 'Core', type: 'Timed', equipment: 'Bodyweight', instructions: 'Circuit · Flat rigid plank back — drive knees smoothly toward elbows. 40s work / 20s rest.', purpose: 'Dynamic core endurance and fat-burning tempo.' },
  { id: 'ex24', name: "Farmer's Carry / Suitcase Walk", muscle: 'Full Body', type: 'Timed', equipment: '2×5 kg DBs / 20 kg Bar', instructions: 'Circuit · Tall crown posture, anti-tilt core bracing, calm deliberate strides. 40s work / 90s rest per round.', purpose: 'Trap endurance, grip strength & anti-tilt core armor.' },
  { id: 'ex25', name: 'Core Armor: Dead Bug + Side Plank + Rev. Crunch', muscle: 'Core', type: 'Repetition', equipment: 'Bodyweight (Mat)', instructions: '3 Rounds: 10/side Dead Bug · 30s/side Side Plank · 12 slow Reverse Crunches. Rest 45s between rounds.', purpose: '360° core stability, obliques & lower-ab control.' },
  { id: 'ex26', name: 'Zone-2 Brisk Walk', muscle: 'Cardio', type: 'Timed', equipment: 'Shoes', instructions: 'Easy fat-oxidizing stride keeping conversation pace effortless (15–20 min optional lean bonus).', purpose: 'Active recovery & lean conditioning without joint stress.' },

  // ── Friday · Upper C (Broad Shoulders, Chest & Arms) ──
  { id: 'ex27', name: '20 kg Barbell Overhead Press (Strict)', muscle: 'Shoulders', type: 'Repetition', equipment: '20 kg Bar', instructions: 'Squeeze glutes & abs tight! Press cleanly vertically; head ducks slightly forward at top lockout.', purpose: 'Overhead shoulder strength, upper traps & torso bracing.' },
  { id: 'ex28', name: 'Archer / Weighted Push-Up', muscle: 'Chest', type: 'Repetition', equipment: 'BW / Band / 5 kg', instructions: 'Peak horizontal chest tension · slow 3s lower, explode evenly up.', purpose: 'Unilateral chest overload & lockout strength.' },
  { id: 'ex29', name: 'Chin-Ups (Underhand, Chest High)', muscle: 'Back', type: 'Repetition', equipment: 'Pull-Up Rod', instructions: 'Underhand grip, pull chest high to rod, controlled 3s descent.', purpose: 'Lower lats + heavy biceps hypertrophy.' },
  { id: 'ex30', name: 'Lateral Raise Drop Set', muscle: 'Shoulders', type: 'Repetition', equipment: '5 kg → 2.5 kg → Band', instructions: 'Superset A1 · 10 + 12 + 15 drop set. Strict clean partials okay ONLY on last 3 band reps — zero shrugging.', purpose: 'High-volume lateral delt cap & width pump.' },
  { id: 'ex31', name: 'Band Triceps Pushdowns', muscle: 'Arms', type: 'Repetition', equipment: 'Band on Pull-Up Rod', instructions: 'Superset A2 · Lock elbows firmly beside ribs, 1s hard squeeze at bottom.', purpose: 'Triceps lateral-head detail and peak contraction.' },
  { id: 'ex32', name: 'Band-Resisted DB Biceps Curl', muscle: 'Arms', type: 'Repetition', equipment: '2×5 kg DBs + Band', instructions: 'Superset B1 · Massive peak contraction — control negative down slowly.', purpose: 'Biceps peak tension across full range of motion.' },
  { id: 'ex33', name: 'Front Raise → 20s Hold', muscle: 'Shoulders', type: 'Repetition', equipment: '2.5 kg DB', instructions: 'Superset B2 · Neutral thumbs-up grip protects front shoulder capsule; finish with 20s isometric hold.', purpose: 'Anterior delt finish & shoulder capsule resilience.' },

  // ── Saturday · Lower B (Posterior Chain, Glutes & Power) ──
  { id: 'ex34', name: '20 kg Barbell Romanian Deadlift (RDL)', muscle: 'Legs', type: 'Repetition', equipment: '20 kg Bar', instructions: 'Laser-straight back, bar shaves shins, 3s slow descent, hard glute lockout. Add band under feet when 4×15 feels smooth.', purpose: 'Hamstring hypertrophy, glute power & spinal durability.' },
  { id: 'ex35', name: 'B-Stance Single-Leg DB RDL', muscle: 'Legs', type: 'Repetition', equipment: '2×5 kg DBs', instructions: 'Rear toe lightly down like a kickstand — hinge hips back smoothly for huge hamstring & glute focus.', purpose: 'Unilateral posterior chain balance and hip strength.' },
  { id: 'ex36', name: 'Barbell Hip Thrust / Glute Bridge', muscle: 'Legs', type: 'Repetition', equipment: '20 kg Bar (towel pad)', instructions: 'Shoulders on sturdy edge or floor; drive through heels for a 2s rock-solid squeeze at top.', purpose: 'Glute max strength & athletic hip extension.' },
  { id: 'ex37', name: 'Goblet / Sumo Tempo Squat (3-1-1)', muscle: 'Legs', type: 'Repetition', equipment: '20 kg Bar / 2×5 kg DBs', instructions: 'Wider stance hits inner thighs + glutes; 3s lower, 1s pause at bottom depth, explode up.', purpose: 'Adductor, quad & glute tempo volume.' },
  { id: 'ex38', name: 'Standing Calf Raise (Slow Stretch)', muscle: 'Legs', type: 'Repetition', equipment: '2×5 kg DBs / 20 kg Bar', instructions: 'Full top height, pause 2s, stretch calves cleanly on edge.', purpose: 'Gastrocnemius & soleus hypertrophy.' },
  { id: 'ex39', name: 'Weighted Hollow Hold / Hang Knee Raise', muscle: 'Core', type: 'Timed', equipment: 'Pull-Up Rod / 2.5 kg DB', instructions: 'Lower back firmly anchored — elite core definition drill (30s hold or 12 strict hanging raises).', purpose: 'Core compression & midline stability.' },

  // ── Sunday · Recovery & Mobility ──
  { id: 'ex40', name: 'Comfortable Leisure Walk', muscle: 'Cardio', type: 'Timed', equipment: 'Shoes', instructions: '20–30 min easy pace to flush leg soreness, support mood & hit weekly cardio.', purpose: 'Active recovery & daily step baseline.' },
  { id: 'ex41', name: 'Full-Body Mobility Flow', muscle: 'Full Body', type: 'Timed', equipment: 'Mat', instructions: '10 min · 30–45s per pose: Child’s pose, doorway chest, 90/90 hips, open-books, gentle hamstring.', purpose: 'Joint range, recovery & posture reset.' },
  { id: 'ex42', name: 'Weekly Prep & Log Audit', muscle: 'Full Body', type: 'Timed', equipment: 'PDF Log', instructions: '10 min · Confirm eggs/soy/dal/fruits stocked, boil eggs if helpful, plan next PR targets & verify 7–8h sleep.', purpose: 'Consistency & progressive overload planning.' },
];

export const DEFAULT_SCHEDULE = {
  1: {
    name: 'Upper A · Chest, Shoulders & Triceps',
    tag: 'PUSH',
    duration: '45–55 min',
    effort: 'RPE 8 (1–2 RIR)',
    warmup: '5 min: Arm circles (30s), Band pull-aparts (2×15), Scapular push-ups (10), Light 2.5 kg lateral swing (12), 1 easy warm-up set floor press.',
    cooldown: '3 min: Doorway chest opener (30s/side), Overhead triceps stretch (25s/side), Slow nasal breaths.',
    tip: 'When you hit the top of the rep range on ALL sets cleanly, slow the lowering to 3 full seconds OR wrap a light resistance band behind the 20 kg bar/back.',
    quote: 'Heavy controlled presses and decline tension build the upper-chest shelf.',
    exercises: [
      { id: 'ex1', name: 'Barbell Floor Press', targetSets: 4, targetReps: 10, repsLabel: '8–12', rest: '90–120s', restSec: 90, tempo: 'RPE 8 · 3s lower, 1s dead stop on floor, explode up cleanly', equipment: '20 kg Bar', muscle: 'Chest' },
      { id: 'ex2', name: 'Decline Push-Ups (Feet Elevated)', targetSets: 3, targetReps: 12, repsLabel: '10–15', rest: '75s', restSec: 75, tempo: 'Upper-chest target · elbows 45°, rigid hips, chest grazes floor', equipment: 'BW + Edge', muscle: 'Chest' },
      { id: 'ex3', name: 'Pike Push-Ups', targetSets: 3, targetReps: 10, repsLabel: '6–12', rest: '90s', restSec: 90, tempo: 'Broad deltoid builder · crown of head angles gently forward', equipment: 'Bodyweight', muscle: 'Shoulders' },
      { id: 'ex4', name: 'DB / Band Lateral Raises', targetSets: 3, targetReps: 18, repsLabel: '15–20', rest: '60s', restSec: 60, tempo: 'Side-delt width · slight lean, stop shoulder height, 2s slow lower', equipment: '2.5 kg / Band', muscle: 'Shoulders' },
      { id: 'ex5', name: 'Band Chest Press', targetSets: 3, targetReps: 15, repsLabel: '12–15', rest: '15s → A2', restSec: 15, tempo: 'Superset A1 · Squeeze inner chest 1s at full reach; zero recoil snap', equipment: 'Band', muscle: 'Chest' },
      { id: 'ex6', name: 'Overhead DB Triceps Ext.', targetSets: 3, targetReps: 15, repsLabel: '12–15', rest: '60s', restSec: 60, tempo: 'Superset A2 · Elbows tucked narrow beside ears; deep controlled stretch', equipment: '5 kg DB', muscle: 'Arms' },
      { id: 'ex7', name: 'Close-Grip Push-Up Finisher', targetSets: 2, targetReps: 15, repsLabel: 'AMRAP−1', rest: '60s', restSec: 60, tempo: 'Stop 1 clean rep before form breaks; wrists comfortable', equipment: 'Bodyweight', muscle: 'Arms' },
    ],
  },
  2: {
    name: 'Lower A · Quads, Glutes & Core Rod Work',
    tag: 'LEGS',
    duration: '45–50 min',
    effort: 'RPE 8 (1–2 RIR)',
    warmup: '6 min: High-knee march (60s), Leg swings (12/leg), Ankle rocks (10/side), Deep squat hold pry (20s), Glute bridges (12).',
    cooldown: '4 min: Couch/kneeling quad stretch (30s/side), Wall calf stretch (30s/side), Supine spinal twist (30s/side).',
    tip: 'Zercher squats (bar cradled snugly in folded towel across elbows) let you safely load the 20 kg bar at home without a rack — huge core, upper-back & quad builder!',
    quote: 'Strong legs drive whole-body hormone & metabolic power. Never skip lower day.',
    exercises: [
      { id: 'ex8', name: 'Bulgarian Split Squats (Rear Foot Up)', targetSets: 4, targetReps: 10, repsLabel: '8–12 / leg', rest: '90s', restSec: 90, tempo: 'Deep controlled stretch · front heel glued', equipment: '2×5 kg / 20 kg*', muscle: 'Legs' },
      { id: 'ex9', name: 'Front-Rack / Zercher 20 kg Squat', targetSets: 3, targetReps: 12, repsLabel: '10–15', rest: '90–120s', restSec: 90, tempo: 'Wrap towel around bar for elbow crook comfort — monster core + quad work', equipment: '20 kg Bar / 2×5', muscle: 'Legs' },
      { id: 'ex10', name: 'Deficit Reverse Lunges', targetSets: 3, targetReps: 10, repsLabel: '10 / leg', rest: '75s', restSec: 75, tempo: 'Step off thick book/plate for extra glute & quad depth', equipment: '2×5 kg DBs', muscle: 'Legs' },
      { id: 'ex11', name: 'Single-Leg Standing Calf Raises', targetSets: 4, targetReps: 14, repsLabel: '12–16 / leg', rest: '45s', restSec: 45, tempo: 'Full bottom stretch, 2s top squeeze, zero bouncing', equipment: '5 kg DB', muscle: 'Legs' },
      { id: 'ex12', name: 'Hanging Knee / Leg Raises', targetSets: 3, targetReps: 12, repsLabel: '10–15', rest: '15s → A2', restSec: 15, tempo: 'Superset A1 · Curl pelvis up gently — NO swinging momentum', equipment: 'Pull-Up Rod', muscle: 'Core' },
      { id: 'ex13', name: 'Forearm RKC Plank', targetSets: 3, targetReps: 35, repsLabel: '30–40s', rest: '60s', restSec: 60, tempo: 'Superset A2 · Pull elbows hard toward toes, squeeze glutes maximally', equipment: 'BW (Mat)', muscle: 'Core' },
    ],
  },
  3: {
    name: 'Upper B · V-Taper Back, Rear Delts & Biceps',
    tag: 'PULL',
    duration: '45–55 min',
    effort: 'RPE 8 (1–2 RIR)',
    warmup: '5 min: Dead hang (2×20s), Scapular pull-ups (10), Band face pulls (15), Cat-cow (8), 1 warm-up set 20 kg row (10 easy).',
    cooldown: '3 min: Door-frame lat stretch (30s/side), Forearm flexor/extensor stretch (25s/side), Dead hang decompress (20s).',
    tip: 'Building toward 10–12 dead-stop pull-ups? Add a 5 kg DB clipped between ankles/knees or pause 1 sec at the top with chin above bar.',
    quote: 'Wide lats and sculpted rear delts create the unmistakable warrior V-taper.',
    exercises: [
      { id: 'ex14', name: 'Strict Pull-Ups (or Chin-Ups)', targetSets: 4, targetReps: 8, repsLabel: '5–10', rest: '120s', restSec: 120, tempo: 'Full stretch bottom, chest to bar; band only if <5 strict; 3s slow lower', equipment: 'Pull-Up Rod', muscle: 'Back' },
      { id: 'ex15', name: '20 kg Barbell Bent-Over Rows', targetSets: 4, targetReps: 12, repsLabel: '10–12', rest: '90s', restSec: 90, tempo: '40° flat-back hinge, pull bar smoothly to lower ribs, pause 1s squeeze', equipment: '20 kg Bar', muscle: 'Back' },
      { id: 'ex16', name: 'One-Arm DB Row (Heavy Strict Pause)', targetSets: 3, targetReps: 12, repsLabel: '12–15 / side', rest: '60s', restSec: 60, tempo: 'Stand on band & grip with DB for extra resistance — pull to hip pocket', equipment: '5 kg + Band', muscle: 'Back' },
      { id: 'ex17', name: 'Resistance-Band Face Pulls', targetSets: 4, targetReps: 18, repsLabel: '15–20', rest: '45–60s', restSec: 45, tempo: 'Rear-delt cap & posture · thumbs point behind ears, hold 1.5s', equipment: 'Band (High)', muscle: 'Shoulders' },
      { id: 'ex18', name: 'Barbell / Dual-DB Biceps Curl', targetSets: 3, targetReps: 12, repsLabel: '10–12', rest: '15s → A2', restSec: 15, tempo: 'Superset A1 · Elbows pinned to ribs; strict upright torso — zero hip swing', equipment: '20 kg / 2×5 kg', muscle: 'Arms' },
      { id: 'ex19', name: 'Hammer Curls', targetSets: 3, targetReps: 14, repsLabel: '12–15', rest: '60s', restSec: 60, tempo: 'Superset A2 · Forearm & brachialis thickness · slow 3-sec descent', equipment: '2×5 kg DBs', muscle: 'Arms' },
      { id: 'ex20', name: 'Towel Dead Hang / Max Active Hang', targetSets: 2, targetReps: 45, repsLabel: 'Max Clean', rest: '60s', restSec: 60, tempo: 'Drape towel over rod for brutal forearm & grip carryover', equipment: 'Pull-Up Rod', muscle: 'Back' },
    ],
  },
  4: {
    name: 'Athletic Conditioning, Core & Mobility',
    tag: 'LEAN',
    duration: '30–38 min',
    effort: 'RPE 7 (crisp sweat)',
    warmup: '4 min: Easy brisk walk/march (90s), World’s greatest stretch (4/side), 90/90 hip switches (8/side), Band pass-throughs (12).',
    cooldown: '5 min: Slow pacing walk (2m), Gentle full-body static stretches (hip flexors, chest, hamstrings, calves).',
    tip: 'Add 1 round (5 total) or tighten rest from 20s to 15s while keeping posture sharp and breathing composed.',
    quote: 'Conditioning reveals the muscle you forged. Move crisp, breathe calm, stay lean.',
    exercises: [
      { id: 'ex21', name: 'High-Knee March / Fast Step Jacks', targetSets: 4, targetReps: 40, repsLabel: '40s', rest: '20s', restSec: 20, tempo: 'Circuit · Drive knees briskly, soft landings, athletic arm pump', equipment: 'Bodyweight', muscle: 'Cardio' },
      { id: 'ex22', name: 'Tempo Bodyweight Squats', targetSets: 4, targetReps: 40, repsLabel: '40s', rest: '20s', restSec: 20, tempo: 'Circuit · Steady continuous rhythm — no locking out lazily', equipment: 'Bodyweight', muscle: 'Legs' },
      { id: 'ex23', name: 'Mountain Climbers (Controlled)', targetSets: 4, targetReps: 40, repsLabel: '40s', rest: '20s', restSec: 20, tempo: 'Circuit · Flat rigid plank back — drive knees smoothly toward elbows', equipment: 'Bodyweight', muscle: 'Core' },
      { id: 'ex24', name: "Farmer's Carry / Suitcase Walk", targetSets: 4, targetReps: 40, repsLabel: '40s', rest: '90s / rd', restSec: 90, tempo: 'Circuit · Tall crown posture, anti-tilt core bracing, calm strides', equipment: '2×5 kg / 20 kg', muscle: 'Full Body' },
      { id: 'ex25', name: 'Core Armor: Dead Bug + Side Plank + Rev. Crunch', targetSets: 3, targetReps: 12, repsLabel: '10/s · 30s/s · 12', rest: '45s', restSec: 45, tempo: '10/side Dead Bug · 30s/side Side Plank · 12 slow Reverse Crunches', equipment: 'BW (Mat)', muscle: 'Core' },
      { id: 'ex26', name: 'Zone-2 Brisk Walk', targetSets: 1, targetReps: 20, repsLabel: '15–20 min', rest: 'Continuous', restSec: 0, tempo: 'Optional lean bonus · Easy fat-oxidizing stride keeping conversation pace effortless', equipment: 'Shoes', muscle: 'Cardio' },
    ],
  },
  5: {
    name: 'Upper C · Broad Shoulders, Chest & Arms',
    tag: 'PUMP',
    duration: '45–55 min',
    effort: 'RPE 8–9 (1 RIR)',
    warmup: '5 min: Shoulder dislocates (12), Band face pulls (15), Easy push-ups (10), 2.5 kg lateral/front raises (10 ea).',
    cooldown: '3 min: Cross-body delt stretch (30s/side), Doorway pec stretch (30s), Overhead triceps stretch (25s/side).',
    tip: 'Classic V-taper + arm definition pump session. Log every rep total cleanly; aim to beat last Friday by +1 rep on two movements.',
    quote: 'Capped shoulders and disciplined arms turn quiet work into unmistakable presence.',
    exercises: [
      { id: 'ex27', name: '20 kg Barbell Overhead Press (Strict)', targetSets: 4, targetReps: 8, repsLabel: '6–10', rest: '120s', restSec: 120, tempo: 'Squeeze glutes & abs tight! Press vertically; head ducks forward slightly at top', equipment: '20 kg Bar', muscle: 'Shoulders' },
      { id: 'ex28', name: 'Archer / Weighted Push-Up', targetSets: 3, targetReps: 10, repsLabel: '8–12', rest: '90s', restSec: 90, tempo: 'Peak horizontal chest tension · slow 3s lower, explode evenly up', equipment: 'BW / Band', muscle: 'Chest' },
      { id: 'ex29', name: 'Chin-Ups (Underhand, Chest High)', targetSets: 3, targetReps: 8, repsLabel: '6–10', rest: '90s', restSec: 90, tempo: 'Hits lower lats + huge biceps stimulus; controlled 3s descent', equipment: 'Pull-Up Rod', muscle: 'Back' },
      { id: 'ex30', name: 'Lateral Raise Drop Set', targetSets: 3, targetReps: 12, repsLabel: '10+12+15', rest: '15s → A2', restSec: 15, tempo: 'Superset A1 · Strict clean partials ONLY on last 3 band reps — zero shrugging', equipment: '5→2.5→Band', muscle: 'Shoulders' },
      { id: 'ex31', name: 'Band Triceps Pushdowns', targetSets: 3, targetReps: 18, repsLabel: '15–20', rest: '60s', restSec: 60, tempo: 'Superset A2 · Lock elbows firmly beside ribs, 1s hard squeeze at bottom', equipment: 'Band on Rod', muscle: 'Arms' },
      { id: 'ex32', name: 'Band-Resisted DB Biceps Curl', targetSets: 3, targetReps: 12, repsLabel: '10–12', rest: '15s → B2', restSec: 15, tempo: 'Superset B1 · Massive peak contraction — control negative down slowly', equipment: '2×5 kg + Band', muscle: 'Arms' },
      { id: 'ex33', name: 'Front Raise → 20s Hold', targetSets: 2, targetReps: 12, repsLabel: '12 + hold', rest: '60s', restSec: 60, tempo: 'Superset B2 · Neutral thumbs-up grip protects front shoulder capsule', equipment: '2.5 kg DB', muscle: 'Shoulders' },
    ],
  },
  6: {
    name: 'Lower B · Posterior Chain, Glutes & Power',
    tag: 'HINGE',
    duration: '45–50 min',
    effort: 'RPE 8 (1–2 RIR)',
    warmup: '6 min: Brisk march (60s), Hip hinge dowel/BW (12), Glute bridge march (10/leg), Lateral leg swings (10/side), Light 20 kg RDL (8 easy).',
    cooldown: '4 min: Seated hamstring stretch (30s/side), Figure-4 glute stretch (30s/side), Calf stretch (30s/side), Deep breathing.',
    tip: 'If 4×15 on 20 kg RDLs feels smooth with zero lower-back rounding, loop a resistance band under your feet and over the bar ends for heavy progressive tension!',
    quote: 'A strong posterior chain protects your spine and powers every athletic move.',
    exercises: [
      { id: 'ex34', name: '20 kg Barbell Romanian Deadlift (RDL)', targetSets: 4, targetReps: 12, repsLabel: '10–15', rest: '90–120s', restSec: 90, tempo: 'Laser-straight back, bar shaves shins, 3s slow descent, hard glute lockout', equipment: '20 kg Bar', muscle: 'Legs' },
      { id: 'ex35', name: 'B-Stance Single-Leg DB RDL', targetSets: 3, targetReps: 10, repsLabel: '10 / leg', rest: '75s', restSec: 75, tempo: 'Rear toe lightly down like kickstand — huge hamstring & glute focus', equipment: '2×5 kg DBs', muscle: 'Legs' },
      { id: 'ex36', name: 'Barbell Hip Thrust / Glute Bridge', targetSets: 4, targetReps: 14, repsLabel: '12–15', rest: '75–90s', restSec: 75, tempo: 'Shoulders on sturdy edge or floor; 2s rock-solid squeeze at top', equipment: '20 kg (towel pad)', muscle: 'Legs' },
      { id: 'ex37', name: 'Goblet / Sumo Tempo Squat (3-1-1)', targetSets: 3, targetReps: 12, repsLabel: '12 (3-1-1)', rest: '90s', restSec: 90, tempo: 'Wider stance hits inner thighs + glutes; pause 1s at bottom depth', equipment: '20 kg Bar / 2×5', muscle: 'Legs' },
      { id: 'ex38', name: 'Standing Calf Raise (Slow Stretch)', targetSets: 3, targetReps: 18, repsLabel: '15–20', rest: '45s', restSec: 45, tempo: 'Full top height, pause 2s, stretch calves cleanly on edge', equipment: '2×5 kg / 20 kg', muscle: 'Legs' },
      { id: 'ex39', name: 'Weighted Hollow Hold / Hang Knee Raise', targetSets: 3, targetReps: 30, repsLabel: '30s / 12', rest: '60s', restSec: 60, tempo: 'Lower back firmly anchored — elite core definition drill', equipment: 'Rod / 2.5 kg DB', muscle: 'Core' },
    ],
  },
  0: {
    name: 'Full Recovery, Mobility & Week Prep',
    tag: 'REST',
    duration: '15–25 min opt.',
    effort: 'Easy / Restorative',
    warmup: 'No intense warm-up. Enjoy daylight, relaxed movement, and family time.',
    cooldown: 'Optional evening 8-min stretch (hips, chest, spine, hamstrings) + calm breathing.',
    tip: 'Use Sunday to confirm you averaged 7–8+ hrs sleep and hit protein targets ≥6 of 7 days — muscles actually grow today!',
    quote: 'Today you rebuild. Eat well, walk easy, sleep deep — come back stronger Monday.',
    exercises: [
      { id: 'ex40', name: 'Comfortable Leisure Walk', targetSets: 1, targetReps: 25, repsLabel: '20–30 min', rest: 'Easy', restSec: 0, tempo: 'Flush leg soreness, support mood & hit WHO weekly cardio easily', equipment: 'Shoes', muscle: 'Cardio' },
      { id: 'ex41', name: 'Full-Body Mobility Flow', targetSets: 1, targetReps: 10, repsLabel: '10 min', rest: '30–45s/pose', restSec: 30, tempo: 'Child’s pose, doorway chest, 90/90 hips, open-books, gentle hamstring', equipment: 'Mat', muscle: 'Full Body' },
      { id: 'ex42', name: 'Weekly Prep & Log Audit', targetSets: 1, targetReps: 10, repsLabel: '10 min', rest: '—', restSec: 0, tempo: 'Check eggs/soy/dal/fruits stocked, boil eggs if helpful, plan next PR targets', equipment: 'PDF Log', muscle: 'Full Body' },
    ],
  },
};

export const WORKOUT_TEMPLATES = [
  { id: 't1', name: 'Upper A · Push Power', emoji: '💪', exercises: DEFAULT_SCHEDULE[1].exercises },
  { id: 't2', name: 'Lower A · Quads & Core', emoji: '🦵', exercises: DEFAULT_SCHEDULE[2].exercises },
  { id: 't3', name: 'Upper B · V-Taper Pull', emoji: '🦾', exercises: DEFAULT_SCHEDULE[3].exercises },
  { id: 't4', name: 'Conditioning & Core Armor', emoji: '🔥', exercises: DEFAULT_SCHEDULE[4].exercises },
  { id: 't5', name: 'Upper C · Shoulders & Arms', emoji: '🏋️', exercises: DEFAULT_SCHEDULE[5].exercises },
  { id: 't6', name: 'Lower B · Hinge & Power', emoji: '⚡', exercises: DEFAULT_SCHEDULE[6].exercises },
];

export const calculateLevel = (xp) => calculateLevelInfo(xp);

// Tactical Selector for Operative Progression
export const getLevelInfo = (state) => calculateLevelInfo(state.gamification?.xp || 0);


const createTask = (overrides = {}) => ({
  id: uuidv4(), title: '', description: '', priority: 'Medium', category: 'Work',
  dueTime: '', completed: false, progress: 0, createdAt: new Date().toISOString(),
  completedAt: null, date: today(), order: 0, isRoutine: false, timeTaken: 0,
  estimatedTime: 0, // In minutes
  ...overrides,
});

const createSet = (overrides = {}) => ({ id: uuidv4(), weight: '', reps: '', completed: false, ...overrides });

const defaultState = {
  theme: 'dark',
  ownerUid: null,
  tasks: {},
  submittedDays: {},
  analytics: {},
  gamification: createFreshGamification(),
  walkingLogs: {},
  pomodoro: { 
    running: false, 
    mode: 'focus', 
    timeLeft: 25 * 60, 
    totalDuration: 25 * 60,
    targetEndTime: null, 
    sessions: 0, 
    linkedTaskId: null,
    history: [],
    totalFocusSeconds: 0
  },
  lastSyncTimestamp: null,
  pendingSync: false,
  journal: {},
  settings: { 
    pomodoroFocus: 25, 
    pomodoroShortBreak: 5, 
    pomodoroLongBreak: 15, 
    notifications: true, 
    motivationalQuotes: true, 
    sound: true,
    notificationSound: 'Default Pulse',
    syncInterval: 5,
    autoSave: true,
    adjustCalorieTargetWithActivity: false
  },
  activeDate: today(),
  currentPage: localStorage.getItem('NeuralOS_activePage') || 'dashboard',
  isSleeping: false,
  sleepSession: null,
  sidebarCollapsed: false,
  navHistory: ['dashboard'],
  focusMode: false,
  user: null,
  authLoading: true,
  activeTimer: null, // { id, type, startTime, date }

  // Routines
  routines: [],
  appliedRoutines: {},
  dismissedRoutines: {},

  // Habits
  habits: [
    { id: 'h1', name: 'Morning Hydration', icon: '💧', color: '#38bdf8', category: 'Health', target: 500, unit: 'ml', frequency: 'daily', scheduledDays: [0, 1, 2, 3, 4, 5, 6], archived: false, createdAt: new Date().toISOString() },
    { id: 'h2', name: 'Read Book / Learn', icon: '📖', color: '#a78bfa', category: 'Learning', target: 20, unit: 'minutes', frequency: 'daily', scheduledDays: [0, 1, 2, 3, 4, 5, 6], archived: false, createdAt: new Date().toISOString() },
    { id: 'h3', name: 'Physical Conditioning', icon: '💪', color: '#f59e0b', category: 'Fitness', target: 45, unit: 'minutes', frequency: 'weekdays', scheduledDays: [1, 2, 3, 4, 5], archived: false, createdAt: new Date().toISOString() },
  ],
  habitLogs: {},

  waterLogs: {},
  waterGoal: 8,
  waterSchedule: INITIAL_WATER_SCHEDULE,
  waterCompletions: {},
  moodLogs: {},
  sleepLogs: {},
  energyLogs: {},
  personalRecords: [],
  bodyMetrics: {},
  missionNotes: {},
  quickNotes: {},
  dailyFocus: {},
  achievements: [],
  workouts: {},
  exerciseLibrary: EXERCISE_LIBRARY_DEFAULT.map((ex) => ({ ...ex })),
  gymActiveDate: today(),
  gymSchedule: DEFAULT_SCHEDULE,
  gymScheduleEnabled: true,
  gymProgramVersion: GYM_PROGRAM_VERSION,
  activeGymTab: 'workout',
  restTimer: { duration: 60, timeLeft: 0, running: false, sound: true },

  // Diet OS Slices
  dietEntries: {},
  customFoods: [],
  savedMeals: [],
  recipes: [],
  favoriteFoods: [],
  nutritionPreferences: {
    dietaryPreference: 'non_vegetarian',
    foodsEnjoyed: [],
    foodsAvoided: [],
    allergies: [],
    measurementUnit: 'metric',
    remindersEnabled: true,
    aiSuggestionsEnabled: true
  },
  dietGoals: {
    age: 25,
    gender: 'male',
    weightKg: 70,
    heightCm: 175,
    activityLevel: 'moderately_active',
    goalType: 'muscle_gain',
    calories: 2200,
    protein: 130,
    carbs: 250,
    fat: 65,
    fiber: 30,
    waterGoalMl: 3000,
    isAutoCalculated: true
  },
  dietActiveDate: today(),

  syncLocked: true,
  isDataLoaded: false,
  syncError: null,

  // Admin & Security
  adminLogs: [],
  adminSimulation: false,

  // ── NEXT-GENERATION EXPANSION SLICES ──
  // 1. Project Management Centre
  projects: [
    {
      id: 'proj_evolution',
      title: 'TaskBar OS 2.0 Evolution',
      description: 'Next-generation feature expansion and autonomous systems integration',
      category: 'Work',
      deadline: '2026-12-31',
      status: 'active',
      milestones: [
        { id: 'm1', title: 'Core Store Architecture', completed: true },
        { id: 'm2', title: 'Interactive Multi-Module Hubs', completed: false },
        { id: 'm3', title: 'Voice & Automation System', completed: false }
      ],
      notes: 'All metrics dynamically verified with zero mock calculations.',
      createdAt: new Date().toISOString()
    }
  ],

  // 2. Goal & Vision Planner
  goals: [
    {
      id: 'goal_ai_eng',
      title: 'Master Autonomous AI Engineering',
      description: 'Build robust agentic architectures with local deterministic fallbacks and tool execution',
      timeHorizon: 'long_term',
      targetDate: '2027-01-01',
      category: 'Learning',
      progress: 60,
      linkedProjects: ['proj_evolution'],
      linkedHabits: ['h2'],
      milestones: [
        { id: 'gm1', title: 'Intent Classification Engine', completed: true },
        { id: 'gm2', title: 'Zero-Resurrection Safety Layer', completed: true },
        { id: 'gm3', title: 'Voice & Speech Integration', completed: false }
      ],
      createdAt: new Date().toISOString()
    }
  ],

  // 3. Second Brain (Knowledge & Memory)
  secondBrain: [
    {
      id: 'brain_1',
      title: 'Kaizen Iteration Protocol',
      content: 'Small, daily iterative improvements compound into massive capability shifts over a 1-year timeline.',
      type: 'idea',
      tags: ['mindset', 'productivity', 'engineering'],
      url: '',
      pinned: true,
      createdAt: new Date().toISOString()
    }
  ],
  jarvisLongTermMemory: [
    {
      id: 'mem_1',
      key: 'preferred_work_cadence',
      value: 'Deep 25-minute Pomodoro focus sprints during high-energy mornings',
      approved: true,
      createdAt: new Date().toISOString()
    }
  ],

  // 4. Learning and Study Centre
  courses: [
    {
      id: 'course_ai_systems',
      title: 'Full-Stack Agentic AI Systems',
      subject: 'Computer Science',
      instructor: 'Autonomous Systems Institute',
      totalHours: 40,
      completedHours: 24,
      topics: [
        { id: 'top_1', title: 'Intent Orchestration & Safety Boundaries', completed: true },
        { id: 'top_2', title: 'Tool Execution & State Reconciliation', completed: true },
        { id: 'top_3', title: 'Interactive Selection Field Configurator', completed: false }
      ],
      notes: 'Ensure clean deterministic fallbacks for offline operational safety.',
      nextRevisionDate: today(),
      createdAt: new Date().toISOString()
    }
  ],
  studySessions: [],

  // 5. Automation Engine
  automations: [
    {
      id: 'auto_morning_prep',
      name: 'Daily Morning Protocol Prep',
      triggerType: 'schedule',
      triggerConfig: { time: '08:00 AM', days: [0, 1, 2, 3, 4, 5, 6] },
      actionType: 'apply_routines',
      actionPayload: { notification: true },
      enabled: true,
      lastRun: null,
      runHistory: []
    },
    {
      id: 'auto_workout_hydration',
      name: 'Post-Workout Hydration Prompt',
      triggerType: 'event',
      triggerConfig: { event: 'workout_completed' },
      actionType: 'log_water',
      actionPayload: { glasses: 2 },
      enabled: true,
      lastRun: null,
      runHistory: []
    }
  ],

  // 6. Custom Dashboard Builder Layout
  dashboardWidgets: [
    { id: 'w_health_score', type: 'health_score', title: 'Daily Health Score', visible: true, size: 'small', order: 0 },
    { id: 'w_metrics_bar', type: 'metrics_bar', title: "Today's Core Metrics", visible: true, size: 'large', order: 1 },
    { id: 'w_next_action', type: 'next_action', title: 'Optimal Next Action', visible: true, size: 'medium', order: 2 },
    { id: 'w_priorities', type: 'priorities', title: "Today's Mission Priorities", visible: true, size: 'medium', order: 3 },
    { id: 'w_active_projects', type: 'active_projects', title: 'Active Projects', visible: true, size: 'medium', order: 4 },
    { id: 'w_active_goals', type: 'active_goals', title: 'Strategic Goals', visible: true, size: 'medium', order: 5 },
    { id: 'w_weekly_trend', type: 'weekly_trend', title: '7-Day Score Trend', visible: true, size: 'large', order: 6 },
    { id: 'w_daily_timeline', type: 'daily_timeline', title: 'Daily Protocol Timeline', visible: true, size: 'large', order: 7 }
  ],

  // 7. Backup & Restore History
  backupHistory: [],

  // 8. Voice & Audio Settings (AI4Bharat Indic Parler-TTS)
  voiceSettings: {
    voiceInputEnabled: true,
    voiceOutputEnabled: true,
    talkbackEnabled: false,
    selectedVoice: 'cinematic_jarvis',
    language: 'en',
    speed: 1.02,
    volume: 1.0,
    pitch: 0.98,
    emotion: 'conversational',
    autoEmotionEnabled: false,
    expressiveness: 1.0,
    autoInterruption: true,
    silenceThresholdMs: 1800,
    ttsProvider: 'rapid_jarvis',
    voiceEngine: 'rapid' // Rapid Expressive JARVIS Engine
  },

  // 9. Calendar Integrations & Permissions
  calendarEvents: [],
  calendarSyncStatus: {
    isConnected: false,
    provider: 'google',
    email: null,
    lastSync: null,
    error: null,
    cachedCount: 0
  },
  integrationPermissions: {
    googleCalendar: true,
    fullAppRead: true,
    autonomousActions: true,
    notifications: true
  },
  toolExecutionHistory: [],

  // 10. Diary OS (Personal Journal, Reflections & Memory)
  diaryEntries: [],
  diaryCategories: DEFAULT_DIARY_CATEGORIES,
  diaryDraft: null,
  diaryReflectionPrompts: DEFAULT_REFLECTION_PROMPTS,
};

export const useStore = create(
  persist(
    immer((set, get) => ({
      ...defaultState,

      // --- Theme ---
      toggleTheme: () => set((s) => { s.theme = s.theme === 'dark' ? 'light' : 'dark'; }),

      // --- Auth ---
      login: async (email, password) => {
        await signInWithEmailAndPassword(auth, email, password);
      },
      isNewUser: false,
      signup: async (email, password, profileData) => {
        let user;
        let isExistingAccount = false;
        try {
          const res = await createUserWithEmailAndPassword(auth, email, password);
          user = res.user;
        } catch (e) {
          if (e.code === 'auth/email-already-in-use') {
            // Sign in to restore existing profile without overwriting data
            const res = await signInWithEmailAndPassword(auth, email, password);
            user = res.user;
            isExistingAccount = true;
          } else {
            throw e;
          }
        }

        const userRef = doc(db, 'users', user.uid);
        let userData;

        if (isExistingAccount) {
          // Fetch existing user doc to protect XP, level, and achievements from being wiped
          const existingSnap = await getDoc(userRef).catch(() => null);
          const existingData = existingSnap?.exists() ? existingSnap.data() : {};
          userData = {
            uid: user.uid,
            email,
            ...profileData,
            ...existingData, // Preserve existing data
            updatedAt: new Date().toISOString()
          };
          await setDoc(userRef, userData, { merge: true });
        } else {
          userData = {
            uid: user.uid,
            email,
            ...profileData,
            createdAt: new Date().toISOString(),
            xp: 0,
            level: 1,
            streak: 0,
            achievements: []
          };
          await setDoc(userRef, userData, { merge: true });
          set((s) => { s.isNewUser = true; });
        }

        return userData;
      },
      requestPasswordReset: async (email) => {
        await sendPasswordResetEmail(auth, email);
      },
      dismissWelcome: () => set((s) => { s.isNewUser = false; }),
      logout: () => {
        cancelPendingSync();
        signOut(auth);
        set((s) => { 
          resetUserDataToFresh(s);
          s.ownerUid = null;
          s.user = null;
          s.authLoading = false;
          s.isNewUser = false;
          s.isDataLoaded = false;
          s.syncLocked = false;
        });
      },
      loginGuest: (guestName = 'Operative') => {
        cancelPendingSync();
        set((s) => {
          if (s.ownerUid !== 'guest_local_user') {
            resetUserDataToFresh(s);
          }
          s.ownerUid = 'guest_local_user';
          s.user = {
            uid: 'guest_local_user',
            email: 'operative@taskbar.local',
            username: guestName.toLowerCase().replace(/\s+/g, '_'),
            fullName: guestName,
            isGuest: true,
            role: 'user',
            customClaims: {}
          };
          syncGamificationMeta(s);
          s.isDataLoaded = true;
          s.syncLocked = true;
          s.authLoading = false;
          s.syncError = null;
        });
      },
      loginAsTestAccount: (role = 'admin') => {
        cancelPendingSync();
        set((s) => {
          const testProfiles = {
            admin: {
              uid: 'test_admin',
              email: 'admin@taskbar.local',
              username: 'administrator',
              fullName: 'Platform Administrator',
              role: 'admin',
              customClaims: { admin: true, role: 'ADMIN' },
              isGuest: true
            },
            user: {
              uid: 'test_standard_user',
              email: 'user@taskbar.local',
              username: 'standard_user',
              fullName: 'Standard User',
              role: 'user',
              customClaims: { admin: false, role: 'USER' },
              isGuest: true
            }
          };

          const targetProfile = (role === 'admin' || role === 'super_admin') ? testProfiles.admin : testProfiles.user;
          resetUserDataToFresh(s);
          s.ownerUid = targetProfile.uid;
          s.user = targetProfile;
          s.isDataLoaded = true;
          s.syncLocked = true;
          s.authLoading = false;
          s.syncError = null;
          s.currentPage = role === 'user' ? 'dashboard' : 'admin';
        });
      },
      wipeDatabaseAndReset: () => {
        cancelPendingSync();
        set((s) => {
          resetUserDataToFresh(s);
          s.ownerUid = null;
          s.user = null;
          s.isDataLoaded = true;
          s.syncLocked = false;
          s.authLoading = false;
          s.currentPage = 'dashboard';
        });
      },
      setUser: (user) => {
        cancelPendingSync();
        set((s) => { 
          if (user && s.ownerUid !== user.uid) {
            resetUserDataToFresh(s);
            s.ownerUid = user.uid;
            s.syncLocked = true;
            s.isDataLoaded = false;
          } else if (!user && s.ownerUid && !s.user?.isGuest) {
            resetUserDataToFresh(s);
            s.ownerUid = null;
          }
          s.user = user; 
          s.authLoading = false; 
        });
      },
      updateUserPassword: async (newPassword) => {
        if (!auth.currentUser) throw new Error('No active operative found');
        await updatePassword(auth.currentUser, newPassword);
      },
      updateProfile: async (updates) => {
        const currentUser = get().user;
        if (!currentUser) throw new Error('No active operative found');
        await updateDoc(doc(db, 'users', currentUser.uid), updates);
        set((s) => {
          if (s.user) Object.assign(s.user, updates);
        });
      },
      setAuthLoading: (loading) => set((s) => { s.authLoading = loading; }),
      setHasHydrated: (val) => set((s) => { s._hasHydrated = val; }),

      // --- Navigation ---
      setPage: (page) => set((s) => { 
        if (s.currentPage !== page) {
          s.navHistory.push(page);
          if (s.navHistory.length > 20) s.navHistory.shift(); // Mission limit
        }
        s.currentPage = page; 
        localStorage.setItem('NeuralOS_activePage', page);
      }),
      goBack: () => set((s) => {
        if (s.navHistory.length > 1) {
          s.navHistory.pop(); // Remove current
          const prev = s.navHistory[s.navHistory.length - 1];
          s.currentPage = prev;
          localStorage.setItem('NeuralOS_activePage', prev);
          return true;
        }
        return false;
      }),
      setSleeping: (v) => set((s) => { s.isSleeping = v; }),
      setActiveDate: (date) => set((s) => { s.activeDate = date; }),
      addAchievement: (title, icon, color) => set((s) => {
        const ach = { id: uuidv4(), date: today(), title, icon, color };
        pushUniqueAchievement(s, ach);
        toast.success(`Achievement Unlocked: ${title} 🏆`, {
          style: { background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--accent-primary)', fontWeight: 900 }
        });
      }),
      setGymActiveDate: (date) => set((s) => { s.gymActiveDate = date; }),
      getLevelInfo: () => calculateLevel(get().gamification?.xp || 0),
      toggleSidebar: () => set((s) => { s.sidebarCollapsed = !s.sidebarCollapsed; }),
      toggleFocusMode: () => set((s) => { s.focusMode = !s.focusMode; }),

      // --- Tasks ---
      getTasksForDate: (date) => {
        const tasks = get().tasks[date] || [];
        return [...tasks].sort((a, b) => a.order - b.order);
      },
      addTask: (taskData, date) => set((s) => {
        const d = date || s.activeDate;
        if (!s.tasks[d]) s.tasks[d] = [];
        s.tasks[d].push(createTask({ ...taskData, date: d, order: s.tasks[d].length }));
      }),
      updateTask: (taskId, date, updates) => set((s) => {
        let targetDate = date;
        if (!targetDate || !s.tasks[targetDate]?.some(t => t.id === taskId)) {
          targetDate = Object.keys(s.tasks).find(d => s.tasks[d]?.some(t => t.id === taskId));
        }
        if (!targetDate || !s.tasks[targetDate]) return;
        const tasks = s.tasks[targetDate];
        const idx = tasks.findIndex((t) => t.id === taskId); if (idx === -1) return;
        Object.assign(tasks[idx], updates);
      }),
      deleteTask: (taskId, date) => set((s) => {
        let targetDate = date;
        if (!targetDate || !s.tasks[targetDate]?.some(t => t.id === taskId)) {
          targetDate = Object.keys(s.tasks).find(d => s.tasks[d]?.some(t => t.id === taskId));
        }
        if (!targetDate || !s.tasks[targetDate]) return;

        const taskToDelete = s.tasks[targetDate].find((t) => t.id === taskId);
        if (s.activeTimer?.id === taskId) s.activeTimer = null;
        s.tasks[targetDate] = s.tasks[targetDate].filter((t) => t.id !== taskId);

        // If the task was completed, reverse its awarded XP to prevent orphaned rewards
        if (taskToDelete?.completed) {
          const datedSourceId = `task:${taskToDelete.id}:${targetDate}`;
          const rev = reverseXpBySourceId(s, datedSourceId, 'Task Deleted');
          if (!rev.allowed) {
            // Legacy fallback for tasks awarded before date-scoped sourceIds
            reverseXpBySourceId(s, `task:${taskToDelete.id}`, 'Task Deleted');
          }
        }

        // If this task was generated from a routine, blacklist this routine instance for this date so it will not regenerate
        if (taskToDelete?.isRoutine && taskToDelete?.routineId) {
          if (!s.dismissedRoutines) s.dismissedRoutines = {};
          if (!s.dismissedRoutines[targetDate]) s.dismissedRoutines[targetDate] = [];
          if (!s.dismissedRoutines[targetDate].includes(taskToDelete.routineId)) {
            s.dismissedRoutines[targetDate].push(taskToDelete.routineId);
          }
        }
      }),
      duplicateTask: (taskId, date) => set((s) => {
        let targetDate = date;
        if (!targetDate || !s.tasks[targetDate]?.some(t => t.id === taskId)) {
          targetDate = Object.keys(s.tasks).find(d => s.tasks[d]?.some(t => t.id === taskId));
        }
        if (!targetDate || !s.tasks[targetDate]) return;
        const tasks = s.tasks[targetDate];
        const task = tasks.find((t) => t.id === taskId); if (!task) return;
        s.tasks[targetDate].push(createTask({ ...task, id: uuidv4(), completed: false, completedAt: null, createdAt: new Date().toISOString(), order: tasks.length }));
      }),
      reorderTasks: (date, orderedIds) => set((s) => {
        if (!s.tasks[date]) return;
        const taskMap = Object.fromEntries(s.tasks[date].map((t) => [t.id, t]));
        s.tasks[date] = orderedIds.map((id, idx) => ({ ...taskMap[id], order: idx }));
      }),
      toggleTaskComplete: (taskId, date) => set((s) => {
        let targetDate = date;
        if (!targetDate || !s.tasks[targetDate]?.some(t => t.id === taskId)) {
          targetDate = Object.keys(s.tasks).find(d => s.tasks[d]?.some(t => t.id === taskId));
        }
        if (!targetDate || !s.tasks[targetDate]) return;
        const tasks = s.tasks[targetDate];
        const task = tasks.find((t) => t.id === taskId); if (!task) return;
        
        // If it's the active timer, stop it first
        if (s.activeTimer?.id === taskId) {
          const elapsed = Math.floor((Date.now() - s.activeTimer.startTime) / 1000);
          task.timeTaken = (task.timeTaken || 0) + elapsed;
          s.activeTimer = null;
        }

        task.completed = !task.completed;
        task.completedAt = task.completed ? new Date().toISOString() : null;
        if (task.completed) task.progress = 100;

        // Idempotent XP logic with Streak Multiplier via Authoritative Engine
        const sourceId = `task:${task.id}:${targetDate}`;
        ensureGamification(s);

        if (task.completed) {
          const streak = s.gamification.streak || 0;
          const multiplier = streak >= 7 ? 1.5 : streak >= 3 ? 1.2 : 1.0;
          const baseXP = PRIORITY_XP[task.priority] || 10;
          const xpDelta = Math.round(baseXP * multiplier);

          const res = processXpAward(s.gamification.xpTransactions, {
            amount: xpDelta,
            category: task.category || 'Work',
            description: `Completed task: ${task.title || task.text || 'Mission'}`,
            sourceId,
            date: targetDate
          });

          if (res.allowed && res.transaction) {
            const prevLvl = calculateLevelInfo(s.gamification.xp || 0).level;
            s.gamification.xpTransactions.unshift(res.transaction);
            s.gamification.xp = (s.gamification.xp || 0) + res.transaction.amount;
            const newLvl = syncGamificationMeta(s).level;

            if (multiplier > 1) {
              toast.success(`Discipline Multiplier (${multiplier}x)! +${xpDelta} XP`, { icon: '🔥' });
            } else {
              toast.success(`Task Complete! +${xpDelta} XP`, { icon: '🎯' });
            }

            if (newLvl > prevLvl) {
              toast.success(`RANK PROMOTION! Level ${newLvl} achieved 🎉`, {
                duration: 5000,
                style: { background: '#10b981', color: '#fff', fontWeight: 900 }
              });
            }
          }
        } else {
          // Reopening task: audit reversal in ledger
          const rev = reverseXpBySourceId(s, sourceId, 'Task Reopened');
          if (rev.allowed) {
            toast('Task reopened — XP reversed.', { icon: '↩️' });
          }
        }

        if (task.completed) {
          const todayStr = today();
          if (s.gamification.lastActiveDate !== todayStr) {
            const last = s.gamification.lastActiveDate;
            if (last) {
              const diff = differenceInDays(parseISO(todayStr), parseISO(last));
              if (diff > 0) {
                s.gamification.streak = diff === 1 ? (s.gamification.streak || 0) + 1 : 1;
                s.gamification.lastActiveDate = todayStr;
              }
            } else {
              s.gamification.streak = 1;
              s.gamification.lastActiveDate = todayStr;
            }
          }
        }
      }),

      startTimer: (id, type, date) => set((s) => {
        // If there's an active timer, stop it first to prevent orphans
        if (s.activeTimer) {
          const { id: oldId, type: oldType, startTime, date: oldDate } = s.activeTimer;
          const elapsed = Math.floor((Date.now() - startTime) / 1000);
          
          if (oldType === 'task' && oldDate) {
            const task = s.tasks[oldDate]?.find(t => t.id === oldId);
            if (task) task.timeTaken = (task.timeTaken || 0) + elapsed;
          } else if (oldType === 'exercise' && oldDate) {
            const ex = s.workouts[oldDate]?.exercises.find(e => e.id === oldId);
            if (ex) ex.timeTaken = (ex.timeTaken || 0) + elapsed;
          }
        }
        
        s.activeTimer = { id, type, startTime: Date.now(), date };
      }),

      stopTimer: () => set((s) => {
        if (!s.activeTimer) return;
        const { id, type, startTime, date } = s.activeTimer;
        const elapsed = Math.floor((Date.now() - startTime) / 1000);

        if (type === 'task') {
          const tasks = s.tasks[date];
          const task = tasks?.find(t => t.id === id);
          if (task) {
            task.timeTaken = (task.timeTaken || 0) + elapsed;
            task.completed = true;
            task.completedAt = new Date().toISOString();
            task.progress = 100;
            // XP logic with Streak Multiplier
            if (!s.gamification.xpTransactions) s.gamification.xpTransactions = [];
            const streak = s.gamification.streak || 0;
            const multiplier = streak >= 7 ? 1.5 : streak >= 3 ? 1.2 : 1.0;
            const baseXP = PRIORITY_XP[task.priority] || 10;
            const xpDelta = Math.round(baseXP * multiplier);
            const sourceId = `task:${task.id}:${date}`;
            const awardRes = processXpAward(s.gamification.xpTransactions, {
              amount: xpDelta,
              category: 'Task',
              description: `Task completed via timer: ${task.title}${multiplier > 1 ? ` (${multiplier}x bonus)` : ''}`,
              sourceId,
              date
            });
            if (awardRes.allowed && awardRes.transaction) {
              s.gamification.xpTransactions.unshift(awardRes.transaction);
              s.gamification.xp = (s.gamification.xp || 0) + awardRes.transaction.amount;
              syncGamificationMeta(s);
              if (multiplier > 1) {
                toast.success(`Discipline Multiplier Active (${multiplier}x)! +${xpDelta} XP`, { icon: '🔥' });
              }
            }
          }
        } else if (type === 'exercise') {
          const workout = s.workouts[date];
          const ex = workout?.exercises.find(e => e.id === id);
          if (ex) {
            ex.timeTaken = (ex.timeTaken || 0) + elapsed;
            ex.completed = true;
          }
        }

        s.activeTimer = null;
      }),

      // Force-clear a stuck timer without side effects (emergency unlock)
      clearActiveTimer: () => set((s) => {
        s.activeTimer = null;
      }),

      // --- ROUTINES ---
      addRoutine: (data) => set((s) => { 
        s.routines.push({ 
          id: uuidv4(), 
          ...data, 
          days: data.days || [0, 1, 2, 3, 4, 5, 6], 
          enabled: true, 
          createdAt: new Date().toISOString() 
        }); 
      }),
      updateRoutine: (id, updates) => set((s) => { 
        const r = s.routines.find(r => r.id === id); 
        if (r) {
          Object.assign(r, updates);
          // Sync existing tasks for the active date if they exist
          const activeTasks = s.tasks[s.activeDate] || [];
          activeTasks.forEach(t => {
            if (t.isRoutine && t.routineId === id) {
              t.title = updates.title || t.title;
              t.description = updates.description || t.description;
              t.priority = updates.priority || t.priority;
              t.category = updates.category || t.category;
              t.dueTime = updates.dueTime || t.dueTime;
            }
          });
        }
      }),
      deleteRoutine: (id) => set((s) => { 
        s.routines = s.routines.filter(r => r.id !== id);
        
        // REFINED DELETION: Only remove UNCOMPLETED tasks for today and the future
        // We preserve historical data (completed tasks) to maintain XP and analytics integrity.
        const todayStr = today();
        Object.keys(s.tasks).forEach(date => {
          if (date >= todayStr) {
            s.tasks[date] = s.tasks[date].filter(t => 
              !t.isRoutine || t.routineId !== id || t.completed
            );
          }
        });
      }),
      toggleRoutine: (id) => set((s) => { 
        const r = s.routines.find(r => r.id === id); 
        if (r) {
          r.enabled = !r.enabled;
          
          // If paused, surgically remove UNCOMPLETED tasks for today and future
          if (!r.enabled) {
            const todayStr = today();
            Object.keys(s.tasks).forEach(date => {
              if (date >= todayStr) {
                s.tasks[date] = s.tasks[date].filter(t => 
                  !t.isRoutine || t.routineId !== id || t.completed
                );
              }
            });
          }
          // If resumed, immediately attempt to apply to today for instant feedback
          if (r.enabled) {
            const todayStr = today();
            // We can't call s.applyRoutinesToDate(todayStr) directly because 's' is the draft
            // But we can replicate the logic or call the method if we structure it right.
            // In Zustand with Immer, it's better to just replicate the logic or ensure the component re-runs it.
            // Actually, the easiest way is to just let the component handle the re-render or do it here.
            
            const dow = new Date(todayStr + 'T12:00:00').getDay();
            if ((r.days || [0,1,2,3,4,5,6]).includes(dow)) {
              if (!s.tasks[todayStr]) s.tasks[todayStr] = [];
              const exists = s.tasks[todayStr].some(t => t.isRoutine && t.routineId === id);
              if (!exists) {
                s.tasks[todayStr].push(createTask({ 
                  title: r.title, 
                  description: r.description, 
                  priority: r.priority, 
                  category: r.category, 
                  dueTime: r.dueTime, 
                  date: todayStr, 
                  isRoutine: true, 
                  routineId: r.id, 
                  order: s.tasks[todayStr].length 
                }));
              }
            }
          }
        }
      }),
      applyRoutinesToDate: (date) => set((s) => {
        const todayStr = today();
        if (date < todayStr) return; // Mission protocol: Only apply to active or future dates
        
        const dow = new Date(date + 'T12:00:00').getDay();
        const enabled = s.routines.filter(r => r.enabled && (r.days || [0,1,2,3,4,5,6]).includes(dow));
        
        if (!s.tasks[date]) s.tasks[date] = [];
        const existingIds = new Set(s.tasks[date].filter(t => t.isRoutine).map(t => t.routineId));
        const dismissed = new Set(s.dismissedRoutines?.[date] || []);
        
        enabled.forEach(r => {
          if (!existingIds.has(r.id) && !dismissed.has(r.id)) {
            s.tasks[date].push(createTask({ 
              title: r.title, 
              description: r.description, 
              priority: r.priority, 
              category: r.category, 
              dueTime: r.dueTime, 
              date, 
              isRoutine: true, 
              routineId: r.id, 
              order: s.tasks[date].length 
            }));
          }
        });
        s.appliedRoutines[date] = true;
      }),

      getRoutineStats: () => {
        const s = get();
        let totalCreated = 0;
        let totalCompleted = 0;
        Object.values(s.tasks || {}).forEach(dayTasks => {
          if (!Array.isArray(dayTasks)) return;
          dayTasks.forEach(t => {
            if (t?.isRoutine) {
              totalCreated++;
              if (t.completed) totalCompleted++;
            }
          });
        });
        return { totalCreated, totalCompleted, activeProtocols: (s.routines || []).filter(r => r.enabled).length };
      },

      // --- HYDRATION ---
      logWater: (date, glasses) => set((s) => {
        const current = Number(s.waterLogs?.[date]);
        const safeCurrent = Number.isFinite(current) ? current : 0;
        const parsed = glasses === undefined || glasses === null ? safeCurrent + 1 : Number(glasses);
        const next = Number.isFinite(parsed) ? parsed : safeCurrent + 1;
        s.waterLogs[date] = Math.max(0, Math.min(20, next));
      }),
      setWaterGoal: (goal) => set((s) => { s.waterGoal = goal; }),
      getHydrationStats: (date) => {
        const s = get();
        const completions = s.waterCompletions[date] || {};
        // VALIDATION PROTOCOL: Only count completions for items that exist in the current schedule
        const completedCount = s.waterSchedule.filter(item => completions[item.id]).length;
        return { completed: completedCount, goal: s.waterSchedule.length };
      },
      toggleWaterScheduleItem: (date, itemId) => set((s) => {
        if (!s.waterCompletions[date]) s.waterCompletions[date] = {};
        // IRREVERSIBLE PROTOCOL: Once checked, it cannot be unchecked.
        if (s.waterCompletions[date][itemId]) {
          toast.error('Mission commitment is irreversible! 💧');
          return;
        }
        s.waterCompletions[date][itemId] = true;
        toast.success('Hydration mission complete! 💧');
      }),
      addWaterScheduleItem: (item) => set((s) => {
        s.waterSchedule.push({ id: uuidv4(), ...item });
      }),
      updateWaterScheduleItem: (itemId, updates) => set((s) => {
        const item = s.waterSchedule.find(i => i.id === itemId);
        if (item) Object.assign(item, updates);
      }),
      removeWaterScheduleItem: (itemId) => set((s) => {
        s.waterSchedule = s.waterSchedule.filter(i => i.id !== itemId);
        // SURGICAL PURGE: Remove this item's completion record across all dates
        Object.keys(s.waterCompletions).forEach(date => {
          if (s.waterCompletions[date][itemId] !== undefined) {
            delete s.waterCompletions[date][itemId];
          }
        });
      }),
      getWorkoutStatus: (date) => {
        const s = get();
        const w = s.workouts[date];
        if (w?.completed) return 'Mission Completed 🏆';
        if (w && w.exercises?.some(ex => ex.sets?.some(st => st.completed))) return 'In Progress ⚡';
        
        // Check if it's a scheduled day in the master schedule
        const dow = new Date(date + 'T12:00:00').getDay();
        const sched = s.gymSchedule[dow];
        if (sched && sched.exercises?.length > 0) return 'Scheduled Mission 📅';
        
        return 'Rest Day / No Activity';
      },

      // --- BIO-HACKING: SLEEP & ENERGY ---
      startSleepSession: (isoTime) => set((s) => {
        const now = isoTime ? new Date(isoTime) : new Date();
        const startDate = format(now, 'yyyy-MM-dd');
        const startTime = format(now, 'HH:mm');
        s.isSleeping = true;
        s.sleepSession = {
          startedAt: now.toISOString(),
          startDate,
          startTime,
        };
      }),
      endSleepSession: (options = {}) => set((s) => {
        const now = new Date();
        const wakeDate = format(now, 'yyyy-MM-dd');
        const wakeTime = format(now, 'HH:mm');
        const session = s.sleepSession;
        const startDate = session?.startDate || options.bedDate || wakeDate;
        const startTime = session?.startTime || options.start || '22:30';
        const startedAtMs = session?.startedAt ? new Date(session.startedAt).getTime() : NaN;
        const computedMinutes = Number.isFinite(startedAtMs)
          ? Math.max(0, Math.min(24 * 60, Math.round((now.getTime() - startedAtMs) / 60000)))
          : null;

        if (!s.sleepLogs || typeof s.sleepLogs !== 'object' || Array.isArray(s.sleepLogs)) {
          s.sleepLogs = {};
        }

        const existing = s.sleepLogs[wakeDate] || {};
        const parsedQuality = Number(options.quality ?? existing.quality);
        const safeQuality = Number.isFinite(parsedQuality)
          ? Math.max(1, Math.min(10, Math.round(parsedQuality)))
          : 7;

        let durationMinutes = computedMinutes;
        if (durationMinutes === null) {
          const [sh, sm] = String(startTime).split(':').map(Number);
          const [eh, em] = String(wakeTime).split(':').map(Number);
          if (Number.isFinite(sh) && Number.isFinite(sm) && Number.isFinite(eh) && Number.isFinite(em)) {
            let diff = (eh * 60 + em) - (sh * 60 + sm);
            if (diff <= 0) diff += 24 * 60;
            durationMinutes = diff;
          } else {
            durationMinutes = 0;
          }
        }

        s.sleepLogs[wakeDate] = {
          ...existing,
          date: wakeDate,
          bedDate: startDate,
          wakeDate,
          start: startTime,
          end: wakeTime,
          durationMinutes,
          hours: Math.round((durationMinutes / 60) * 10) / 10,
          quality: safeQuality,
          notes: options.notes !== undefined ? String(options.notes) : (existing.notes || ''),
          updatedAt: now.toISOString(),
        };
        s.isSleeping = false;
        s.sleepSession = null;
      }),
      logSleep: (date, data = {}) => set((s) => {
        if (!s.sleepLogs || typeof s.sleepLogs !== 'object' || Array.isArray(s.sleepLogs)) {
          s.sleepLogs = {};
        }
        const targetDate = date || today();
        const existing = s.sleepLogs[targetDate] || { start: '22:30', end: '06:30', quality: 7, notes: '' };
        const merged = { ...existing, ...data };

        // Normalize quality labels ("Good", "Great", etc.) into numeric 1-10
        const qualityMap = { poor: 3, bad: 2, fair: 5, okay: 5, average: 5, good: 7, great: 9, excellent: 10, optimal: 10 };
        let quality = merged.quality;
        if (typeof quality === 'string') {
          const qNum = Number(quality);
          quality = Number.isFinite(qNum) ? qNum : (qualityMap[quality.trim().toLowerCase()] ?? 7);
        }
        if (!Number.isFinite(Number(quality))) quality = 7;
        quality = Math.max(1, Math.min(10, Math.round(Number(quality))));

        const start = typeof merged.start === 'string' && /^\d{2}:\d{2}$/.test(merged.start) ? merged.start : '';
        const end = typeof merged.end === 'string' && /^\d{2}:\d{2}$/.test(merged.end) ? merged.end : '';

        let durationMinutes = 0;
        let bedDate = merged.bedDate || targetDate;
        const wakeDate = merged.wakeDate || targetDate;

        if (start && end) {
          const [sh, sm] = start.split(':').map(Number);
          const [eh, em] = end.split(':').map(Number);
          const startMins = sh * 60 + sm;
          const endMins = eh * 60 + em;
          let diff = endMins - startMins;
          if (diff <= 0) {
            diff += 24 * 60;
            if (!data.bedDate) {
              const prevDay = new Date(`${targetDate}T12:00:00`);
              prevDay.setDate(prevDay.getDate() - 1);
              bedDate = format(prevDay, 'yyyy-MM-dd');
            }
          }
          durationMinutes = diff;
        } else if (Number.isFinite(Number(merged.durationMinutes)) && Number(merged.durationMinutes) > 0) {
          durationMinutes = Math.round(Number(merged.durationMinutes));
        } else if (Number.isFinite(Number(merged.hours)) && Number(merged.hours) > 0) {
          durationMinutes = Math.round(Number(merged.hours) * 60);
        }

        const hours = Math.round((durationMinutes / 60) * 10) / 10;

        s.sleepLogs[targetDate] = {
          ...merged,
          date: targetDate,
          bedDate,
          wakeDate,
          start,
          end,
          durationMinutes,
          hours,
          quality,
          notes: typeof merged.notes === 'string' ? merged.notes : '',
          updatedAt: new Date().toISOString(),
        };
      }),
      deleteSleepLog: (date) => set((s) => {
        if (s.sleepLogs && s.sleepLogs[date]) {
          delete s.sleepLogs[date];
        }
      }),
      logEnergy: (date, time, level) => set((s) => {
        if (!s.energyLogs || typeof s.energyLogs !== 'object' || Array.isArray(s.energyLogs)) {
          s.energyLogs = {};
        }
        if (!Array.isArray(s.energyLogs[date])) s.energyLogs[date] = [];
        const safeLevel = Math.max(1, Math.min(10, Math.round(Number(level) || 5)));
        const existingIdx = s.energyLogs[date].findIndex(l => l && l.time === time);
        if (existingIdx >= 0) {
          s.energyLogs[date][existingIdx].level = safeLevel;
        } else {
          s.energyLogs[date].push({ time, level: safeLevel, timestamp: new Date().toISOString() });
          s.energyLogs[date].sort((a, b) => String(a.time).localeCompare(String(b.time)));
        }
      }),

      logMood: (date, mood, note) => set((s) => { s.moodLogs[date] = { mood, note: note || '' }; }),
      setQuickNote: (date, text) => set((s) => {
        const targetDate = date || today();
        if (!s.quickNotes || typeof s.quickNotes !== 'object' || Array.isArray(s.quickNotes)) {
          s.quickNotes = {};
        }
        if (!text || !String(text).trim()) {
          s.quickNotes[targetDate] = [];
          return;
        }
        const trimmed = String(text).trim();
        s.quickNotes[targetDate] = [
          { id: uuidv4(), text: trimmed, timestamp: new Date().toISOString(), color: 'var(--accent-primary)' }
        ];
      }),
      updateJournal: (date, data) => set((s) => {
        if (!s.journal[date]) s.journal[date] = { text: '', mood: 5, water: 0, sleep: 7 };
        Object.assign(s.journal[date], data);
      }),
      setDailyFocus: (date, text) => set((s) => { s.dailyFocus[date] = text; }),
      
      // --- NEURAL SCRATCHPAD ---
      addQuickNote: (dateOrText, text) => set((s) => {
        let targetDate = today();
        let noteText = '';
        if (text !== undefined) {
          targetDate = dateOrText || today();
          noteText = text;
        } else {
          noteText = dateOrText || '';
        }
        if (!s.quickNotes) s.quickNotes = {};
        if (!s.quickNotes[targetDate]) s.quickNotes[targetDate] = [];
        const id = uuidv4();
        s.quickNotes[targetDate].unshift({ id, text: noteText, timestamp: new Date().toISOString(), color: 'var(--accent-primary)' });
      }),
      deleteQuickNote: (date, id) => set((s) => {
        const targetDate = date || today();
        if (s.quickNotes && Array.isArray(s.quickNotes[targetDate])) {
          s.quickNotes[targetDate] = s.quickNotes[targetDate].filter(n => n && n.id !== id && n.text?.toLowerCase() !== String(id || '').toLowerCase());
        }
      }),
      updateQuickNote: (date, id, text) => set((s) => {
        if (!s.quickNotes || !Array.isArray(s.quickNotes[date])) return;
        const note = s.quickNotes[date].find(n => n && n.id === id);
        if (note) note.text = text;
      }),

      // --- SUBMIT DAY ---
      submitDay: (date) => set((s) => {
        const tasks = s.tasks[date] || [];
        const total = tasks.length, completed = tasks.filter(t => t.completed).length;
        const isPerfect = total >= 3 && completed === total;
        const todayStr = today();
        const daysFromToday = differenceInDays(parseISO(todayStr), parseISO(date));
        const isEligibleDate = daysFromToday >= 0 && daysFromToday <= 7;
        
        s.submittedDays[date] = true;
        s.analytics[date] = { score: total > 0 ? Math.round((completed / total) * 100) : 0, total, completed, submittedAt: new Date().toISOString() };
        
        // Perfect Mission Bonus (requires at least 3 tasks & recent/current date to prevent farming)
        if (isPerfect && isEligibleDate) {
          ensureGamification(s);
          const bonusSourceId = `perfect_day_${date}`;
          const bonusRes = processXpAward(s.gamification.xpTransactions, {
            amount: 250,
            category: 'Mission',
            description: `100% Day Completion Bonus for ${date}`,
            sourceId: bonusSourceId,
            date
          });
          if (bonusRes.allowed && bonusRes.transaction) {
            const prevLvl = calculateLevelInfo(s.gamification.xp || 0).level;
            s.gamification.xpTransactions.unshift(bonusRes.transaction);
            s.gamification.xp = (s.gamification.xp || 0) + bonusRes.transaction.amount;
            const newLvl = syncGamificationMeta(s).level;
            toast.success(`MISSION MASTERED: 100% Completion Bonus! +250 XP`, { icon: '🏆', duration: 5000 });
            if (newLvl > prevLvl) {
              toast.success(`RANK PROMOTION! Level ${newLvl} achieved 🎉`, {
                duration: 5000,
                style: { background: '#10b981', color: '#fff', fontWeight: 900 }
              });
            }
          }
        }

        // Streak Management (never let past date submissions overwrite a newer streak date)
        if (daysFromToday >= 0) {
          const last = s.gamification.lastActiveDate;
          if (last) {
            const diff = differenceInDays(parseISO(date), parseISO(last));
            if (diff === 1) {
              s.gamification.streak = (s.gamification.streak || 0) + 1;
              s.gamification.lastActiveDate = date;
            } else if (diff > 1) {
              s.gamification.streak = 1;
              s.gamification.lastActiveDate = date;
            }
          } else {
            s.gamification.streak = 1;
            s.gamification.lastActiveDate = date;
          }
        }
      }),
      unlockDay: (date) => set((s) => {
        delete s.submittedDays[date];
        reverseXpBySourceId(s, `perfect_day_${date}`, 'Day Unlocked');
      }),
      resetDayTasks: (date) => set((s) => {
        const tasks = s.tasks[date] || [];
        reverseXpBySourceId(s, `perfect_day_${date}`, 'Day Tasks Reset');
        tasks.forEach(t => {
          if (t.completed) {
            reverseXpBySourceId(s, `task:${t.id}:${date}`, 'Day Tasks Reset');
          }
          t.completed = false;
          t.completedAt = null;
          t.timeTaken = 0;
          t.progress = 0;
        });
        delete s.submittedDays[date];
        if (s.activeTimer?.date === date && s.activeTimer?.type === 'task') {
          s.activeTimer = null;
        }
      }),
      postponeTask: (taskId, fromDate, toDate) => set((s) => {
        let sourceDate = fromDate;
        if (!sourceDate || !s.tasks[sourceDate]?.some(t => t.id === taskId)) {
          sourceDate = Object.keys(s.tasks).find(d => s.tasks[d]?.some(t => t.id === taskId));
        }
        if (!sourceDate || !s.tasks[sourceDate]) return;

        const tasks = s.tasks[sourceDate];
        const taskIdx = tasks.findIndex(t => t.id === taskId);
        if (taskIdx === -1) return;
        const [task] = tasks.splice(taskIdx, 1);
        if (!s.tasks[toDate]) s.tasks[toDate] = [];
        s.tasks[toDate].push({ ...task, date: toDate, completed: false, timeTaken: 0 });

        // If a routine task is moved away from sourceDate, don't resurrect it on sourceDate
        if (task?.isRoutine && task?.routineId) {
          if (!s.dismissedRoutines) s.dismissedRoutines = {};
          if (!s.dismissedRoutines[sourceDate]) s.dismissedRoutines[sourceDate] = [];
          if (!s.dismissedRoutines[sourceDate].includes(task.routineId)) {
            s.dismissedRoutines[sourceDate].push(task.routineId);
          }
        }
      }),
      updateMissionLog: (date, text) => set((s) => {
        if (!s.journal[date]) s.journal[date] = { text: '', mood: 5, water: 0, sleep: 7 };
        s.journal[date].text = text;
      }),
      setTaskReminder: (date, taskId, time) => set((s) => {
        const tasks = s.tasks[date] || [];
        const task = tasks.find(t => t.id === taskId);
        if (task) task.reminderAt = time;
      }),
      addMissionNote: (dateOrText, text) => set((s) => {
        let targetDate = today();
        let noteText = '';
        if (text !== undefined) {
          targetDate = dateOrText || today();
          noteText = text;
        } else {
          noteText = dateOrText || '';
        }
        if (!s.missionNotes) s.missionNotes = {};
        if (!s.missionNotes[targetDate]) s.missionNotes[targetDate] = [];
        s.missionNotes[targetDate].unshift({ id: uuidv4(), text: noteText, timestamp: new Date().toISOString() });
      }),
      deleteMissionNote: (date, noteId) => set((s) => {
        const targetDate = date || today();
        if (s.missionNotes && s.missionNotes[targetDate]) {
          s.missionNotes[targetDate] = s.missionNotes[targetDate].filter(n => n.id !== noteId && n.text?.toLowerCase() !== noteId?.toLowerCase());
        }
      }),
      editMissionNote: (date, noteId, text) => set((s) => {
        const note = s.missionNotes?.[date]?.find(n => n.id === noteId);
        if (note) {
          note.text = text;
          note.timestamp = new Date().toISOString(); 
        }
      }),

      // --- POMODORO (PERSISTENT ABSOLUTE-TIME ARCHITECTURE) ---
      setPomodoroState: (updates) => set((s) => { Object.assign(s.pomodoro, updates); }),

      startPomodoro: (mode, durationMinutes, linkedTaskId = null) => set((s) => {
        const targetMode = mode || s.pomodoro.mode || 'focus';
        const focusMins = s.settings.pomodoroFocus || 25;
        const shortBreakMins = s.settings.pomodoroShortBreak || 5;
        const longBreakMins = s.settings.pomodoroLongBreak || 15;

        const mins = durationMinutes || (targetMode === 'focus' ? focusMins : targetMode === 'short-break' ? shortBreakMins : longBreakMins);
        const totalDuration = mins * 60;
        const now = Date.now();

        s.pomodoro.running = true;
        s.pomodoro.mode = targetMode;
        s.pomodoro.totalDuration = totalDuration;
        s.pomodoro.timeLeft = totalDuration;
        s.pomodoro.targetEndTime = now + (totalDuration * 1000);
        if (linkedTaskId !== null) s.pomodoro.linkedTaskId = linkedTaskId;
      }),

      pausePomodoro: () => set((s) => {
        if (!s.pomodoro.running) return;
        const now = Date.now();
        if (s.pomodoro.targetEndTime) {
          s.pomodoro.timeLeft = Math.max(0, Math.ceil((s.pomodoro.targetEndTime - now) / 1000));
        }
        s.pomodoro.running = false;
        s.pomodoro.targetEndTime = null;
      }),

      resumePomodoro: () => set((s) => {
        if (s.pomodoro.running || s.pomodoro.timeLeft <= 0) return;
        const now = Date.now();
        s.pomodoro.running = true;
        s.pomodoro.targetEndTime = now + (s.pomodoro.timeLeft * 1000);
      }),

      resetPomodoro: () => set((s) => {
        const targetMode = s.pomodoro.mode || 'focus';
        const focusMins = s.settings.pomodoroFocus || 25;
        const shortBreakMins = s.settings.pomodoroShortBreak || 5;
        const longBreakMins = s.settings.pomodoroLongBreak || 15;
        const mins = targetMode === 'focus' ? focusMins : targetMode === 'short-break' ? shortBreakMins : longBreakMins;
        const totalDuration = mins * 60;

        s.pomodoro.running = false;
        s.pomodoro.targetEndTime = null;
        s.pomodoro.timeLeft = totalDuration;
        s.pomodoro.totalDuration = totalDuration;
      }),

      skipPomodoroSession: () => set((s) => {
        const currentMode = s.pomodoro.mode;
        const nextMode = currentMode === 'focus' ? 'short-break' : 'focus';
        const focusMins = s.settings.pomodoroFocus || 25;
        const shortBreakMins = s.settings.pomodoroShortBreak || 5;
        const mins = nextMode === 'focus' ? focusMins : shortBreakMins;
        const totalDuration = mins * 60;

        s.pomodoro.running = false;
        s.pomodoro.targetEndTime = null;
        s.pomodoro.mode = nextMode;
        s.pomodoro.timeLeft = totalDuration;
        s.pomodoro.totalDuration = totalDuration;
      }),

      completePomodoroSession: (sessionId) => set((s) => {
        if (!s.pomodoro.running && !sessionId) return;
        s.pomodoro.running = false;
        s.pomodoro.targetEndTime = null;
        s.pomodoro.timeLeft = 0;
        
        const isFocus = s.pomodoro.mode === 'focus';
        if (isFocus) {
          s.pomodoro.sessions = (s.pomodoro.sessions || 0) + 1;
          const sessionSecs = s.pomodoro.totalDuration || (25 * 60);
          s.pomodoro.totalFocusSeconds = (s.pomodoro.totalFocusSeconds || 0) + sessionSecs;

          // If linked to a task, update the task's timeTaken
          if (s.pomodoro.linkedTaskId) {
            const todayStr = today();
            const todayTasks = s.tasks[todayStr] || [];
            const linked = todayTasks.find(t => t.id === s.pomodoro.linkedTaskId);
            if (linked) {
              linked.timeTaken = (linked.timeTaken || 0) + sessionSecs;
            }
          }

          // Anti-farming idempotent XP award (+25 XP)
          const sid = sessionId || `focus_${today()}_${Date.now()}`;
          ensureGamification(s);
          const awardRes = processXpAward(s.gamification.xpTransactions, {
            amount: 25,
            category: 'Focus',
            description: `Completed ${Math.round(sessionSecs / 60)}-minute Focus Session`,
            sourceId: sid
          });
          if (awardRes.allowed && awardRes.transaction) {
            s.gamification.xpTransactions.unshift(awardRes.transaction);
            s.gamification.xp = (s.gamification.xp || 0) + awardRes.transaction.amount;
            syncGamificationMeta(s);
          }

          if (!s.pomodoro.history) s.pomodoro.history = [];
          s.pomodoro.history.unshift({
            id: sid,
            mode: 'focus',
            durationMinutes: Math.round(sessionSecs / 60),
            completedAt: new Date().toISOString(),
            taskId: s.pomodoro.linkedTaskId
          });
        }
      }),

      // --- HABITS ACTIONS ---
      addHabit: (habitData) => set((s) => {
        if (!s.habits) s.habits = [];
        const newHabit = {
          id: uuidv4(),
          name: habitData.name || 'New Habit',
          icon: habitData.icon || '⭐',
          color: habitData.color || '#6e6aff',
          category: habitData.category || 'Health',
          target: Number(habitData.target) || 1,
          unit: habitData.unit || 'times',
          frequency: habitData.frequency || 'daily',
          scheduledDays: habitData.scheduledDays || [0, 1, 2, 3, 4, 5, 6],
          reminderTime: habitData.reminderTime || '',
          notes: habitData.notes || '',
          archived: false,
          createdAt: new Date().toISOString()
        };
        s.habits.push(newHabit);
      }),

      updateHabit: (id, updates) => set((s) => {
        if (!s.habits) return;
        const habit = s.habits.find(h => h.id === id);
        if (habit) Object.assign(habit, updates);
      }),

      deleteHabit: (id) => set((s) => {
        if (!s.habits) return;
        ensureGamification(s);
        // Reverse any active XP earned from this habit so deleting & recreating cannot farm XP
        const activeHabitAwards = getActiveSourceIdsByPrefix(s.gamification.xpTransactions, `habit:${id}:`);
        activeHabitAwards.forEach((srcId) => reverseXpBySourceId(s, srcId, 'Habit Deleted'));
        s.habits = s.habits.filter(h => h.id !== id);
        if (s.habitLogs) {
          Object.keys(s.habitLogs).forEach(dateKey => {
            if (s.habitLogs[dateKey]?.[id] !== undefined) {
              delete s.habitLogs[dateKey][id];
            }
          });
        }
      }),

      toggleArchiveHabit: (id) => set((s) => {
        if (!s.habits) return;
        const habit = s.habits.find(h => h.id === id);
        if (habit) habit.archived = !habit.archived;
      }),

      logHabit: (habitId, date, completed) => set((s) => {
        const d = date || today();
        if (!s.habitLogs) s.habitLogs = {};
        if (!s.habitLogs[d]) s.habitLogs[d] = {};

        const prevDone = !!s.habitLogs[d][habitId];
        const nextDone = completed !== undefined ? Boolean(completed) : !prevDone;
        s.habitLogs[d][habitId] = nextDone;

        const habit = (s.habits || []).find(h => h.id === habitId);
        const habitName = habit?.name || 'Habit';
        const sourceId = `habit:${habitId}:${d}`;
        ensureGamification(s);

        if (nextDone && !prevDone) {
          const awardRes = processXpAward(s.gamification.xpTransactions, {
            amount: 15,
            category: 'Habit',
            description: `Completed habit: ${habitName}`,
            sourceId,
            date: d
          });
          if (awardRes.allowed && awardRes.transaction) {
            s.gamification.xpTransactions.unshift(awardRes.transaction);
            s.gamification.xp = (s.gamification.xp || 0) + awardRes.transaction.amount;
            syncGamificationMeta(s);
          }
        } else if (!nextDone && prevDone) {
          reverseXpBySourceId(s, sourceId, 'Habit Unchecked');
        }
      }),

      // --- SETTINGS & DATA ---
      updateSettings: (updates) => set((s) => { Object.assign(s.settings, updates); }),
      
      exportData: (formatType = 'json') => {
        const state = get();
        if (formatType === 'csv') {
          // Flatten tasks to CSV
          const rows = [['Date', 'Title', 'Priority', 'Category', 'Completed', 'TimeTakenSeconds']];
          Object.entries(state.tasks || {}).forEach(([d, list]) => {
            (list || []).forEach(t => {
              rows.push([d, t.title || '', t.priority || 'Medium', t.category || 'Work', t.completed ? 'Yes' : 'No', t.timeTaken || 0]);
            });
          });
          const csvStr = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
          const blob = new Blob([csvStr], { type: 'text/csv' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `TaskBar_OS_Tasks_${format(new Date(), 'yyyy-MM-dd')}.csv`;
          a.click();
          URL.revokeObjectURL(url);
          toast.success('Tasks CSV exported successfully! 📂');
          return;
        }

        const exportObj = {
          tasks: state.tasks,
          routines: state.routines,
          habits: state.habits,
          habitLogs: state.habitLogs,
          workouts: state.workouts,
          gamification: state.gamification,
          journal: state.journal,
          waterLogs: state.waterLogs,
          waterSchedule: state.waterSchedule,
          waterCompletions: state.waterCompletions,
          moodLogs: state.moodLogs,
          sleepLogs: state.sleepLogs,
          sleepSession: state.sleepSession,
          isSleeping: state.isSleeping,
          energyLogs: state.energyLogs,
          walkingLogs: state.walkingLogs,
          bodyMetrics: state.bodyMetrics,
          personalRecords: state.personalRecords,
          exerciseLibrary: state.exerciseLibrary,
        gymProgramVersion: state.gymProgramVersion,
        gymSchedule: state.gymSchedule,
          dietEntries: state.dietEntries,
          customFoods: state.customFoods,
          savedMeals: state.savedMeals,
          recipes: state.recipes,
          dietGoals: state.dietGoals,
        nutritionPreferences: state.nutritionPreferences,
          pomodoro: state.pomodoro,
          settings: state.settings,
          missionNotes: state.missionNotes,
          submittedDays: state.submittedDays,
          exportDate: new Date().toISOString(),
          version: '1.2.0'
        };
        const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `TaskBar_OS_Backup_${format(new Date(), 'yyyy-MM-dd')}.json`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success('Intelligence exported successfully! 📂');
      },

      syncMissionNotifications: async () => {
        const s = get();
        if (!s.settings.notifications) return;
        
        await NotificationService.cancelAll();
        const now = new Date();
        const todayStr = today();

        // 1. Water Reminders
        if (s.waterSchedule.length > 0) {
          s.waterSchedule.forEach((item, idx) => {
            const [time, period] = item.time.split(' ');
            let [hours, minutes] = time.split(':').map(Number);
            if (period === 'PM' && hours < 12) hours += 12;
            if (period === 'AM' && hours === 12) hours = 0;
            
            const scheduleDate = new Date();
            scheduleDate.setHours(hours, minutes, 0, 0);
            
            if (scheduleDate > now && !s.waterCompletions[todayStr]?.[item.id]) {
              NotificationService.scheduleTacticalAlert({
                id: 1000 + idx,
                title: 'Hydration Protocol 💧',
                body: `Operative, it is time for your ${item.amount} hydration mission.`,
                date: scheduleDate
              });
            }
          });
        }

        // 2. Task Reminders
        const tasks = s.tasks[todayStr] || [];
        tasks.forEach((t, idx) => {
          if (t.reminderAt && !t.completed) {
            const [time, period] = t.reminderAt.split(' ');
            let [hours, minutes] = time.split(':').map(Number);
            if (period === 'PM' && hours < 12) hours += 12;
            if (period === 'AM' && hours === 12) hours = 0;
            
            const scheduleDate = new Date();
            scheduleDate.setHours(hours, minutes, 0, 0);
            
            if (scheduleDate > now) {
              NotificationService.scheduleTacticalAlert({
                id: 2000 + idx,
                title: 'Mission Task Alert ⚡',
                body: `Priority ${t.priority}: ${t.title} is scheduled for now.`,
                date: scheduleDate
              });
            }
          }
        });

        // 3. Gym Reminder (if not started)
        const workout = s.workouts[todayStr];
        if (!workout || !workout.completed) {
          const gymTime = new Date();
          gymTime.setHours(18, 0, 0, 0); // Default 6 PM gym reminder if not specified
          if (gymTime > now) {
            NotificationService.scheduleTacticalAlert({
              id: 3000,
              title: 'Fitness OS Protocol 🏋️',
              body: 'Prepare for today\'s physical conditioning mission.',
              date: gymTime
            });
          }
        }
      },

      importData: (jsonStr) => {
        try {
          const data = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
          if (!data || typeof data !== 'object') throw new Error('Invalid backup format');
          
          const keys = [
            'tasks', 'workouts', 'gamification', 'journal', 'routines', 
            'habits', 'habitLogs', 'dietEntries', 'customFoods', 'savedMeals',
            'recipes', 'dietGoals', 'walkingLogs', 'pomodoro',
            'waterLogs', 'waterSchedule', 'waterCompletions', 'moodLogs', 
            'sleepLogs', 'energyLogs',
            'bodyMetrics', 'personalRecords', 'exerciseLibrary', 'settings', 
            'missionNotes', 'submittedDays'
          ];

          set((s) => {
            keys.forEach(key => {
              if (data[key] !== undefined) s[key] = data[key];
            });
            syncAchievementsCollections(s);
            reconcileStateGamification(s);
          });
          toast.success('Intelligence synchronized from backup! 🧠');
          return { success: true };
        } catch (err) {
          toast.error('Data corruption detected in backup file.');
          console.error('Import error:', err);
          return { success: false, error: err.message };
        }
      },

      // ===== GYM ACTIONS =====
      setActiveGymTab: (tab) => set((s) => { s.activeGymTab = tab; }),
      syncLibrary: () => set((s) => { s.exerciseLibrary = [...EXERCISE_LIBRARY_DEFAULT]; }),
      addExerciseToLibrary: (data) => set((s) => { s.exerciseLibrary.push({ id: uuidv4(), ...data, custom: true }); }),
      updateExerciseInLibrary: (id, updates) => set((s) => { const e = s.exerciseLibrary.find(e => e.id === id); if (e) Object.assign(e, updates); }),
      removeExerciseFromLibrary: (id) => set((s) => { s.exerciseLibrary = s.exerciseLibrary.filter(e => e.id !== id); }),

      setGymScheduleDay: (dayOfWeek, scheduleData) => set((s) => {
        s.gymSchedule[dayOfWeek] = JSON.parse(JSON.stringify(scheduleData));
      }),
      resetGymSchedule: () => set((s) => {
        const customExercises = Array.isArray(s.exerciseLibrary)
          ? s.exerciseLibrary.filter((ex) => ex && ex.custom)
          : [];
        s.exerciseLibrary = [...EXERCISE_LIBRARY_DEFAULT, ...customExercises];
        s.gymSchedule = DEFAULT_SCHEDULE;
        s.gymProgramVersion = GYM_PROGRAM_VERSION;

        // Immediately refresh uncompleted, unstarted workouts (including today & active day)
        const datesToRefresh = new Set([today(), s.gymActiveDate].filter(Boolean));
        datesToRefresh.forEach((d) => {
          const existing = s.workouts[d];
          if (!existing || (!existing.completed && !workoutHasCompletedSets(existing))) {
            const dow = new Date(d + 'T12:00:00').getDay();
            const sched = s.gymSchedule[dow];
            if (sched && sched.exercises?.length > 0) {
              s.workouts[d] = buildWorkoutFromSchedule(d, sched);
            }
          }
        });
        upgradeStaleWorkoutsInState(s.workouts, s.gymSchedule);
      }),

      applyGymScheduleForDate: (date, force = false) => set((s) => {
        const dow = new Date(date + 'T12:00:00').getDay();
        const sched = s.gymSchedule[dow];
        if (!sched || !sched.exercises?.length) return;

        const existing = s.workouts[date];
        const isStaleOldPlan = Boolean(
          existing &&
          !existing.completed &&
          !workoutHasCompletedSets(existing) &&
          OLD_SCHEDULE_NAMES.has(existing.name)
        );
        const canForceReplace = Boolean(force && (!existing || !existing.completed));

        if (!existing || isStaleOldPlan || canForceReplace) {
          s.workouts[date] = buildWorkoutFromSchedule(date, sched);
        }
      }),

      applyTemplate: (date, template) => set((s) => {
        s.workouts[date] = {
          id: uuidv4(), date, name: template.name, completed: false,
          exercises: template.exercises.map(ex => ({
            ...ex, id: uuidv4(), 
            sets: Array.from({ length: parseInt(ex.targetSets) || 3 }).map(() => createSet({ reps: ex.targetReps }))
          }))
        };
      }),
      resetWorkout: (date) => set((s) => { 
        const w = s.workouts[date];
        if (!w) return;
        ensureGamification(s);

        if (w.completed) {
          const workoutSourceId = `workout_${w.id || date}_${date}`;
          reverseXpBySourceId(s, workoutSourceId, 'Workout Reset');
          if (s.gamification.lastGymDate === date) {
            s.gamification.gymStreak = Math.max(0, (s.gamification.gymStreak || 0) - 1);
            s.gamification.lastGymDate = null; 
          }
        }

        // Reverse all active set XP for this workout date so reset cannot farm sets
        (w.exercises || []).forEach(ex => {
          (ex.sets || []).forEach(st => {
            if (st.completed) {
              reverseXpBySourceId(s, `set_${st.id}_${date}`, 'Workout Reset');
              reverseXpBySourceId(s, `gym:${date}:${ex.id}:${st.id}`, 'Workout Reset');
            }
          });
        });

        // In-place reset
        w.completed = false;
        w.xpEarned = 0;
        w.exercises.forEach(ex => {
          ex.completed = false;
          ex.timeTaken = 0;
          ex.sets.forEach(set => {
            set.completed = false;
          });
        });
        
        // Also clear active timer if it was for this workout
        if (s.activeTimer?.date === date && s.activeTimer?.type === 'exercise') {
          s.activeTimer = null;
        }
      }),

      addExerciseToWorkout: (date, exercise) => set((s) => {
        if (!s.workouts[date]) s.workouts[date] = { id: uuidv4(), date, name: 'Custom Workout', exercises: [], completed: false };
        s.workouts[date].exercises.push({ ...exercise, id: uuidv4(), sets: [createSet()] });
      }),
      removeExerciseFromWorkout: (date, exId) => set((s) => {
        if (!s.workouts[date]) return;
        const ex = s.workouts[date].exercises.find(e => e.id === exId);
        if (ex) {
          (ex.sets || []).forEach(st => {
            if (st.completed) {
              reverseXpBySourceId(s, `set_${st.id}_${date}`, 'Exercise Removed');
              reverseXpBySourceId(s, `gym:${date}:${exId}:${st.id}`, 'Exercise Removed');
            }
          });
        }
        s.workouts[date].exercises = s.workouts[date].exercises.filter(e => e.id !== exId);
      }),

      addSet: (date, exId) => set((s) => {
        const ex = s.workouts[date]?.exercises.find(e => e.id === exId);
        if (ex) ex.sets.push(createSet());
      }),
      removeSet: (date, exId, setId) => set((s) => {
        const ex = s.workouts[date]?.exercises.find(e => e.id === exId);
        if (ex) {
          const st = ex.sets.find(item => item.id === setId);
          if (st?.completed) {
            reverseXpBySourceId(s, `set_${setId}_${date}`, 'Set Deleted');
            reverseXpBySourceId(s, `gym:${date}:${exId}:${setId}`, 'Set Deleted');
          }
          ex.sets = ex.sets.filter(item => item.id !== setId);
        }
      }),
      updateSet: (date, exId, setId, updates) => set((s) => {
        const ex = s.workouts[date]?.exercises.find(e => e.id === exId);
        const st = ex?.sets.find(s => s.id === setId);
        if (st) Object.assign(st, updates);
      }),
      completeGymSet: (date, exerciseId, setId) => set((s) => {
        const ex = s.workouts[date]?.exercises.find(e => e.id === exerciseId);
        const st = ex?.sets.find(s => s.id === setId);
        if (st && !st.completed) {
          st.completed = true;
          const sourceId = `set_${setId}_${date}`;
          ensureGamification(s);
          const res = processXpAward(s.gamification.xpTransactions, {
            amount: 5,
            category: 'Fitness',
            description: `Set Completed: ${ex.name}`,
            sourceId,
            date
          });
          if (res.allowed && res.transaction) {
            s.gamification.xpTransactions.unshift(res.transaction);
            s.gamification.xp = (s.gamification.xp || 0) + res.transaction.amount;
            syncGamificationMeta(s);
          }
        }
      }),
      uncompleteGymSet: (date, exerciseId, setId) => set((s) => {
        const ex = s.workouts[date]?.exercises.find(e => e.id === exerciseId);
        const st = ex?.sets.find(s => s.id === setId);
        if (st && st.completed) {
          st.completed = false;
          reverseXpBySourceId(s, `set_${setId}_${date}`, 'Set Reopened');
          reverseXpBySourceId(s, `gym:${date}:${exerciseId}:${setId}`, 'Set Reopened');
        }
      }),
      deleteGymSet: (date, exerciseId, setId) => set((s) => {
        const ex = s.workouts[date]?.exercises.find(e => e.id === exerciseId);
        if (ex) {
          const st = ex.sets.find(item => item.id === setId);
          if (st?.completed) {
            reverseXpBySourceId(s, `set_${setId}_${date}`, 'Set Deleted');
            reverseXpBySourceId(s, `gym:${date}:${exerciseId}:${setId}`, 'Set Deleted');
          }
          ex.sets = ex.sets.filter(item => item.id !== setId);
        }
      }),
      awardXP: (payload) => set((s) => {
        ensureGamification(s);
        const prevLvl = calculateLevelInfo(s.gamification.xp).level;
        const res = processXpAward(s.gamification.xpTransactions, payload);
        if (res.allowed && res.transaction) {
          s.gamification.xpTransactions.unshift(res.transaction);
          s.gamification.xp += res.transaction.amount;
          const newLvl = syncGamificationMeta(s).level;
          if (newLvl > prevLvl) {
            toast.success(`LEVEL UP! Operative reached Level ${newLvl} 🎉`, {
              duration: 6000,
              style: { background: '#10b981', color: '#fff', fontWeight: 900 }
            });
          }
        }
      }),

      reconcileXP: () => set((s) => {
        ensureGamification(s);
        const res = reconcileLifetimeXp(s.gamification.xp, s.gamification.xpTransactions);
        s.gamification.xp = res.finalXp;
        syncGamificationMeta(s);
      }),

      toggleSetComplete: (date, exId, setId) => set((s) => {
        if (setId === 'dummy' || setId === 'init') {
          const dow = new Date(date + 'T12:00:00').getDay();
          const sched = s.gymSchedule[dow];
          if (sched) {
            s.workouts[date] = {
              id: uuidv4(), date, name: sched.name, completed: false,
              exercises: sched.exercises.map(ex => ({
                ...ex, id: uuidv4(), 
                sets: Array.from({ length: parseInt(ex.targetSets) || 3 }).map(() => createSet({ reps: ex.targetReps }))
              }))
            };
          }
          return;
        }
        const ex = s.workouts[date]?.exercises.find(e => e.id === exId);
        const st = ex?.sets.find(s => s.id === setId);
        if (st) {
          ensureGamification(s);
          st.completed = !st.completed;
          if (st.completed) {
            const restSeconds = typeof ex.restSec === 'number' ? ex.restSec : 60;
            if (restSeconds > 0) {
              s.restTimer.duration = restSeconds;
              s.restTimer.timeLeft = restSeconds;
              s.restTimer.running = true;
            }

            // Anti-Farming XP Award per Completed Set (+5 XP)
            const setRes = processXpAward(s.gamification.xpTransactions, {
              amount: 5,
              category: 'Workout',
              description: `Completed set (${ex.name}: ${st.weight || 0}kg × ${st.reps || 0} reps)`,
              sourceId: `set_${setId}_${date}`,
              date
            });
            if (setRes.allowed && setRes.transaction) {
              s.gamification.xpTransactions.unshift(setRes.transaction);
              s.gamification.xp += setRes.transaction.amount;
              syncGamificationMeta(s);
            }

            // Automatic PR Detection (max 1 PR bonus per exercise per day to prevent delete/re-add farming)
            const numWeight = Number(st.weight) || 0;
            const numReps = Number(st.reps) || 0;
            if (numWeight > 0 && numReps > 0) {
              const prResult = detectPersonalRecords({
                exerciseName: ex.name,
                setWeight: numWeight,
                setReps: numReps,
                existingPRs: s.personalRecords || []
              });
              if (prResult.isPR && prResult.prRecord) {
                if (!s.personalRecords) s.personalRecords = [];
                s.personalRecords.unshift(prResult.prRecord);
                
                const normEx = String(ex.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '_');
                const prSourceId = `pr:${normEx}:${date}`;
                const prRes = processXpAward(s.gamification.xpTransactions, {
                  amount: 50,
                  category: 'Personal Record',
                  description: prResult.message,
                  sourceId: prSourceId,
                  date
                });
                if (prRes.allowed && prRes.transaction) {
                  s.gamification.xpTransactions.unshift(prRes.transaction);
                  s.gamification.xp += prRes.transaction.amount;
                  syncGamificationMeta(s);
                }

                toast.success(prResult.message, { 
                  icon: '🏆', 
                  duration: 5000, 
                  style: { background: '#8b5cf6', color: '#fff', fontWeight: 900 } 
                });
              }
            }
          } else {
            // Reversing set completion cleanly restores XP ledger
            reverseXpBySourceId(s, `set_${setId}_${date}`, 'Set Unchecked');
            reverseXpBySourceId(s, `gym:${date}:${exId}:${setId}`, 'Set Unchecked');
          }
        }
      }),

      completeWorkout: async (date) => {
        set((s) => {
          const w = s.workouts[date]; if (!w) return;
          ensureGamification(s);
          const completedSets = w.exercises.flatMap(e => e.sets).filter(st => st.completed);
          
          let totalVolumeKg = 0;
          completedSets.forEach(st => {
            totalVolumeKg += (Number(st.weight) || 0) * (Number(st.reps) || 0);
          });

          // Central Calorie expenditure estimation
          const durationMins = Math.max(15, Math.round((w.exercises.reduce((a, e) => a + (e.timeTaken || 0), 0)) / 60) || 45);
          const estCalories = estimateStrengthWorkoutCalories({
            durationMinutes: durationMins,
            totalVolumeKg,
            completedSets: completedSets.length,
            weightKg: s.dietGoals?.weightKg || 70
          });

          w.completed = true;
          w.estimatedCalories = estCalories.estimatedCalories;
          w.totalVolumeKg = totalVolumeKg;
          w.completedSetsCount = completedSets.length;

          // Anti-Farming XP Award for Workout Completion (+50 XP)
          const sourceId = `workout_${w.id || date}_${date}`;
          const xpRes = processXpAward(s.gamification.xpTransactions, {
            amount: 50,
            category: 'Workout',
            description: `Workout completed: ${w.name} (${completedSets.length} sets, ~${estCalories.estimatedCalories} kcal)`,
            sourceId,
            date
          });

          if (xpRes.allowed && xpRes.transaction) {
            s.gamification.xpTransactions.unshift(xpRes.transaction);
            s.gamification.xp += xpRes.transaction.amount;
            w.xpEarned = xpRes.transaction.amount;
            syncGamificationMeta(s);
          }

          // Streak Management (guard against past date overwriting newer gymStreak)
          const last = s.gamification.lastGymDate;
          if (last) {
            const diff = differenceInDays(parseISO(date), parseISO(last));
            if (diff === 1) {
              s.gamification.gymStreak = (s.gamification.gymStreak || 0) + 1;
              s.gamification.lastGymDate = date;
            } else if (diff > 1) {
              s.gamification.gymStreak = 1;
              s.gamification.lastGymDate = date;
            }
          } else {
            s.gamification.gymStreak = 1;
            s.gamification.lastGymDate = date;
          }

          // Check and unlock verified achievements (writes to both slices & deduplicates)
          const unlocked = checkAndUnlockAchievements(s);
          if (unlocked.length > 0) {
            unlocked.forEach(ach => {
              const achRecord = { id: ach.id, title: ach.title, icon: ach.icon, color: ach.color, date };
              pushUniqueAchievement(s, achRecord);
              const achXpRes = processXpAward(s.gamification.xpTransactions, {
                amount: ach.xp,
                category: 'Achievement',
                description: `Unlocked Achievement: ${ach.title}`,
                sourceId: `ach_${ach.id}`,
                date
              });
              if (achXpRes.allowed && achXpRes.transaction) {
                s.gamification.xpTransactions.unshift(achXpRes.transaction);
                s.gamification.xp += achXpRes.transaction.amount;
                syncGamificationMeta(s);
              }
              toast.success(`Achievement Unlocked: ${ach.title} 🏆 (+${ach.xp} XP)`, { duration: 5000 });
            });
          }
        });
        await get().syncFirestore();
      },

      // --- Body Metrics ---
      logBodyMetrics: (date, data) => set((s) => {
        // DATA INTEGRITY GUARD: Ensure bodyMetrics is an object (legacy fix)
        if (Array.isArray(s.bodyMetrics)) s.bodyMetrics = {};
        if (!s.bodyMetrics[date]) s.bodyMetrics[date] = {};
        Object.assign(s.bodyMetrics[date], data);
      }),

      // --- Rest Timer ---
      startRestTimer: (duration = 60) => set((s) => {
        s.restTimer.duration = duration;
        s.restTimer.timeLeft = duration;
        s.restTimer.running = true;
      }),
      stopRestTimer: () => set((s) => { s.restTimer.running = false; s.restTimer.timeLeft = 0; }),
      tickRestTimer: () => set((s) => {
        if (s.restTimer.timeLeft > 0) {
          s.restTimer.timeLeft -= 1;
        } else {
          s.restTimer.running = false;
          // MISSION COMPLETE: Play notification soundscape
          playNotificationSound(s.settings.notificationSound || 'Neural Ping');
          toast.success('Rest interval complete. Re-engage mission! ⚡', { icon: '🏋️' });
          NotificationService.fireImmediate({
            id: 9999,
            title: 'Rest Interval Complete ⚡',
            body: 'Re-engage mission!'
          });
        }
      }),
      setRestTimer: (updates) => set((s) => { Object.assign(s.restTimer, updates); }),

      // --- DIET OS ACTIONS ---
      setDietActiveDate: (date) => set((s) => { s.dietActiveDate = date; }),
      
      addDietEntry: (entryData, date) => set((s) => {
        const d = date || s.dietActiveDate || today();
        if (!s.dietEntries[d]) s.dietEntries[d] = [];
        
        const food = entryData.food || {
          id: entryData.foodId || uuidv4(),
          name: entryData.foodName || entryData.name || 'Food item',
          category: entryData.category || 'Other',
          calories: entryData.calories || entryData.calculatedNutrients?.calories || 0,
          protein: entryData.protein || entryData.calculatedNutrients?.protein || 0,
          carbs: entryData.carbs || entryData.calculatedNutrients?.carbs || 0,
          fat: entryData.fat || entryData.calculatedNutrients?.fat || 0,
          fiber: entryData.fiber || entryData.calculatedNutrients?.fiber || 0,
          servingSize: 100,
          servingUnit: 'g'
        };

        const qty = Number(entryData.quantity || entryData.quantityGrams || 100);
        const unit = entryData.unit || 'g';

        // Calculate nutrients at save time to preserve historical accuracy
        const calculatedNutrients = entryData.calculatedNutrients || calculateEntryNutrients(
          food,
          qty,
          unit
        );

        const newEntry = {
          id: entryData.id || uuidv4(),
          foodId: food.id || uuidv4(),
          foodName: food.name || entryData.foodName || entryData.name || 'Food item',
          category: food.category || entryData.category || 'Other',
          meal: entryData.meal || entryData.mealType || 'Lunch',
          quantity: qty,
          unit: unit,
          rawOrCooked: entryData.rawOrCooked || food.rawOrCooked || 'cooked',
          calculatedNutrients,
          createdAt: new Date().toISOString()
        };

        s.dietEntries[d].push(newEntry);
        toast.success(`Logged ${newEntry.foodName} (${newEntry.quantity}${newEntry.unit})`, { icon: '🥗' });
      }),

      updateDietEntry: (entryId, date, updates) => set((s) => {
        const entries = s.dietEntries[date]; if (!entries) return;
        const idx = entries.findIndex(e => e.id === entryId); if (idx === -1) return;
        
        const entry = entries[idx];
        if (updates.quantity || updates.unit || updates.food) {
          const foodObj = updates.food || { 
            servingSize: entry.calculatedNutrients ? entry.quantity : 100, 
            servingUnit: entry.unit,
            calories: entry.calculatedNutrients.calories,
            protein: entry.calculatedNutrients.protein,
            carbs: entry.calculatedNutrients.carbs,
            fat: entry.calculatedNutrients.fat,
            fiber: entry.calculatedNutrients.fiber,
            sugar: entry.calculatedNutrients.sugar,
            sodium: entry.calculatedNutrients.sodium
          };
          const q = updates.quantity !== undefined ? Number(updates.quantity) : entry.quantity;
          const u = updates.unit || entry.unit;
          entry.calculatedNutrients = calculateEntryNutrients(foodObj, q, u);
        }

        Object.assign(entry, updates);
        toast.success('Food entry updated', { icon: '✏️' });
      }),

      deleteDietEntry: (entryId, date) => set((s) => {
        if (!s.dietEntries[date]) return;
        s.dietEntries[date] = s.dietEntries[date].filter(e => e.id !== entryId);
        toast.success('Entry removed', { icon: '🗑️' });
      }),

      addCustomFood: (foodData) => set((s) => {
        const newFood = {
          id: `custom_${uuidv4()}`,
          name: foodData.name,
          category: foodData.category || 'Custom Foods',
          servingSize: Number(foodData.servingSize) || 100,
          servingUnit: foodData.servingUnit || 'g',
          calories: Number(foodData.calories) || 0,
          protein: Number(foodData.protein) || 0,
          carbs: Number(foodData.carbs) || 0,
          fat: Number(foodData.fat) || 0,
          fiber: Number(foodData.fiber) || 0,
          sugar: Number(foodData.sugar) || 0,
          sodium: Number(foodData.sodium) || 0,
          source: 'User Custom',
          rawOrCooked: foodData.rawOrCooked || 'cooked',
          isCustom: true
        };
        s.customFoods.push(newFood);
        toast.success(`Created custom food: ${newFood.name}`, { icon: '🍲' });
      }),

      toggleFavoriteFood: (foodId) => set((s) => {
        if (!s.favoriteFoods) s.favoriteFoods = [];
        if (s.favoriteFoods.includes(foodId)) {
          s.favoriteFoods = s.favoriteFoods.filter(id => id !== foodId);
        } else {
          s.favoriteFoods.push(foodId);
        }
      }),

      saveMealTemplate: (mealData) => set((s) => {
        if (!s.savedMeals) s.savedMeals = [];
        s.savedMeals.push({
          id: uuidv4(),
          name: mealData.name,
          items: mealData.items || [],
          createdAt: new Date().toISOString()
        });
        toast.success(`Saved meal template: ${mealData.name}`, { icon: '🍱' });
      }),

      deleteMealTemplate: (id) => set((s) => {
        if (s.savedMeals) s.savedMeals = s.savedMeals.filter(m => m.id !== id);
      }),

      saveRecipe: (recipeData) => set((s) => {
        if (!s.recipes) s.recipes = [];
        s.recipes.push({
          id: uuidv4(),
          name: recipeData.name,
          servings: Number(recipeData.servings) || 1,
          ingredients: recipeData.ingredients || [],
          totals: recipeData.totals || {},
          perServing: recipeData.perServing || {},
          createdAt: new Date().toISOString()
        });
        toast.success(`Recipe saved: ${recipeData.name}`, { icon: '📖' });
      }),

      deleteRecipe: (id) => set((s) => {
        if (s.recipes) s.recipes = s.recipes.filter(r => r.id !== id);
      }),

      logMeal: (mealType, items = [], date) => set((s) => {
        const d = date || s.dietActiveDate || today();
        if (!s.dietEntries[d]) s.dietEntries[d] = [];

        items.forEach(item => {
          const food = item.food || {
            servingSize: item.servingSize || 100,
            servingUnit: item.unit || 'g',
            calories: item.calories || 0,
            protein: item.protein || 0,
            carbs: item.carbs || 0,
            fat: item.fat || 0,
            fiber: item.fiber || 0,
            sugar: item.sugar || 0,
            sodium: item.sodium || 0
          };
          const quantity = Number(item.quantity) || 1;
          const unit = item.unit || food.servingUnit || 'g';
          const calculatedNutrients = item.calculatedNutrients || item.nutrients || calculateEntryNutrients(food, quantity, unit);

          s.dietEntries[d].push({
            id: uuidv4(),
            foodId: item.foodId || food.id || `food_${Date.now()}_${Math.random()}`,
            foodName: item.foodName || food.name || 'Food item',
            category: item.category || food.category || 'Other',
            meal: mealType || item.meal || 'Lunch',
            quantity,
            unit,
            rawOrCooked: item.rawOrCooked || food.rawOrCooked || 'cooked',
            calculatedNutrients,
            createdAt: new Date().toISOString()
          });
        });

        toast.success(`Logged ${items.length} item(s) to ${mealType}`, { icon: '🍱' });
      }),

      duplicateMeal: (sourceDate, targetDate, mealType) => set((s) => {
        const srcEntries = s.dietEntries[sourceDate] || [];
        const matching = mealType ? srcEntries.filter(e => (e.meal || '').toLowerCase() === mealType.toLowerCase()) : srcEntries;
        if (matching.length === 0) {
          toast.error(`No ${mealType || ''} meals found on ${sourceDate}`);
          return;
        }

        const tDate = targetDate || s.dietActiveDate || today();
        if (!s.dietEntries[tDate]) s.dietEntries[tDate] = [];

        matching.forEach(entry => {
          s.dietEntries[tDate].push({
            ...entry,
            id: uuidv4(),
            createdAt: new Date().toISOString()
          });
        });

        toast.success(`Duplicated ${matching.length} items to ${tDate}`, { icon: '📋' });
      }),

      updateNutritionPreferences: (prefs) => set((s) => {
        if (!s.nutritionPreferences) {
          s.nutritionPreferences = {
            dietaryPreference: 'non_vegetarian',
            foodsEnjoyed: [],
            foodsAvoided: [],
            allergies: [],
            measurementUnit: 'metric',
            remindersEnabled: true,
            aiSuggestionsEnabled: true
          };
        }
        Object.assign(s.nutritionPreferences, prefs);
        toast.success('Dietary preferences updated', { icon: '⚙️' });
      }),

      updateDietGoals: (goalsData) => set((s) => {
        Object.assign(s.dietGoals, goalsData);
        toast.success('Diet goals updated!', { icon: '🎯' });
      }),

      // --- WALKING & DAILY ACTIVITY ACTIONS ---
      logWalkingActivity: (param1, param2) => set((s) => {
        let d, activityData;
        if (typeof param1 === 'string' && param1.match(/^\d{4}-\d{2}-\d{2}$/)) {
          d = param1;
          activityData = param2 || {};
        } else if (typeof param2 === 'string' && param2.match(/^\d{4}-\d{2}-\d{2}$/)) {
          d = param2;
          activityData = param1 || {};
        } else if (typeof param1 === 'object') {
          activityData = param1 || {};
          d = param2 || s.dietActiveDate || s.gymActiveDate || today();
        } else {
          d = param1 || s.dietActiveDate || today();
          activityData = param2 || {};
        }

        if (!s.walkingLogs) s.walkingLogs = {};
        if (!s.walkingLogs[d] || !Array.isArray(s.walkingLogs[d])) s.walkingLogs[d] = [];

        const heightCm = s.dietGoals?.heightCm || 175;
        const weightKg = s.dietGoals?.weightKg || 70;

        let calcResult;
        if (activityData.inputMode === 'steps') {
          calcResult = calculateWalkingFromSteps({
            steps: activityData.steps,
            heightCm,
            weightKg,
            intensityKey: activityData.intensity || 'normal'
          });
        } else if (activityData.inputMode === 'distance') {
          calcResult = calculateWalkingFromDistance({
            distanceKm: activityData.distanceKm,
            heightCm,
            weightKg,
            intensityKey: activityData.intensity || 'normal'
          });
        } else {
          calcResult = calculateWalkingFromDuration({
            durationMinutes: activityData.durationMinutes,
            heightCm,
            weightKg,
            intensityKey: activityData.intensity || 'normal'
          });
        }

        const logEntry = {
          id: activityData.id || uuidv4(),
          date: d,
          inputMode: activityData.inputMode || 'steps',
          ...calcResult,
          timestamp: new Date().toISOString()
        };

        s.walkingLogs[d] = deduplicateWalkingActivity(s.walkingLogs[d], logEntry);

        // Daily Walking Milestone XP (+15 XP once per day when daily total >= 3000 steps or >= 20 min)
        const dailyLogs = Array.isArray(s.walkingLogs[d]) ? s.walkingLogs[d] : [];
        const totalSteps = dailyLogs.reduce((sum, l) => sum + (Number(l?.steps) || 0), 0);
        const totalDuration = dailyLogs.reduce((sum, l) => sum + (Number(l?.durationMinutes) || 0), 0);
        if (totalSteps >= 3000 || totalDuration >= 20) {
          ensureGamification(s);
          const sourceId = `walk_daily:${d}`;
          const xpRes = processXpAward(s.gamification.xpTransactions, {
            amount: 15,
            category: 'Walking',
            description: `Daily Walking Milestone: ${totalSteps.toLocaleString()} steps (~${Math.round(totalDuration)} min)`,
            sourceId,
            date: d
          });
          if (xpRes.allowed && xpRes.transaction) {
            s.gamification.xpTransactions.unshift(xpRes.transaction);
            s.gamification.xp += xpRes.transaction.amount;
            syncGamificationMeta(s);
          }
        }

        toast.success(`Logged Walking: ${calcResult.steps.toLocaleString()} steps (~${calcResult.estimatedCalories} kcal)`, { icon: '🚶' });
      }),

      deleteWalkingLog: (date, logId) => set((s) => {
        if (s.walkingLogs && s.walkingLogs[date]) {
          s.walkingLogs[date] = s.walkingLogs[date].filter(l => l.id !== logId);
          // Reverse legacy per-log XP if any
          reverseXpBySourceId(s, `walk_${logId}_${date}`, 'Walking Log Deleted');
          // Reverse daily milestone XP if remaining total falls below threshold
          const remaining = Array.isArray(s.walkingLogs[date]) ? s.walkingLogs[date] : [];
          const totalSteps = remaining.reduce((sum, l) => sum + (Number(l?.steps) || 0), 0);
          const totalDuration = remaining.reduce((sum, l) => sum + (Number(l?.durationMinutes) || 0), 0);
          if (totalSteps < 3000 && totalDuration < 20) {
            reverseXpBySourceId(s, `walk_daily:${date}`, 'Daily Walking Below Milestone');
          }
          toast.success('Activity log removed', { icon: '🗑️' });
        }
      }),

      // --- CROSS-MODULE INTELLIGENCE ENGINE SELECTORS ---
      getDailySnapshot: (date) => getDailySnapshot(get(), date || today()),
      getTodayPriorities: (date) => getTodayPriorities(get(), date || today()),
      getNextAction: (date) => getNextAction(get(), date || today()),
      getCrossModuleInsights: (date) => generateCrossModuleInsights(get(), date || today()),
      getGlobalConsistencyStreaks: () => getGlobalConsistencyStreaks(get()),
      calculateCorrelationData: (daysCount) => calculateCorrelationData(get(), daysCount || 14),

      // ── NEXT-GENERATION EXPANSION ACTIONS ──
      // 1. Project Management Actions
      addProject: (proj) => set((s) => {
        const newProj = {
          id: proj.id || `proj_${Date.now()}`,
          title: proj.title || 'Untitled Project',
          description: proj.description || '',
          category: proj.category || 'Work',
          deadline: proj.deadline || '',
          status: proj.status || 'active',
          milestones: proj.milestones || [],
          notes: proj.notes || '',
          createdAt: new Date().toISOString()
        };
        s.projects = [newProj, ...(s.projects || [])];
        toast.success(`Project "${newProj.title}" initiated`, { icon: '📁' });
      }),

      updateProject: (id, updates) => set((s) => {
        s.projects = (s.projects || []).map(p => p.id === id ? { ...p, ...updates } : p);
        toast.success('Project updated', { icon: '💾' });
      }),

      deleteProject: (id) => set((s) => {
        const found = (s.projects || []).find(p => p.id === id);
        s.projects = (s.projects || []).filter(p => p.id !== id);
        toast.success(`Project "${found?.title || ''}" removed`, { icon: '🗑️' });
      }),

      addProjectMilestone: (projectId, title) => set((s) => {
        s.projects = (s.projects || []).map(p => {
          if (p.id === projectId) {
            const ms = p.milestones || [];
            return {
              ...p,
              milestones: [...ms, { id: `m_${Date.now()}`, title, completed: false }]
            };
          }
          return p;
        });
      }),

      toggleProjectMilestone: (projectId, milestoneId) => set((s) => {
        s.projects = (s.projects || []).map(p => {
          if (p.id === projectId) {
            return {
              ...p,
              milestones: (p.milestones || []).map(m => m.id === milestoneId ? { ...m, completed: !m.completed } : m)
            };
          }
          return p;
        });
      }),

      deleteProjectMilestone: (projectId, milestoneId) => set((s) => {
        s.projects = (s.projects || []).map(p => {
          if (p.id === projectId) {
            return {
              ...p,
              milestones: (p.milestones || []).filter(m => m.id !== milestoneId)
            };
          }
          return p;
        });
      }),

      // 2. Goal & Vision Planner Actions
      addGoal: (goal) => set((s) => {
        const newGoal = {
          id: goal.id || `goal_${Date.now()}`,
          title: goal.title || 'Untitled Goal',
          description: goal.description || '',
          timeHorizon: goal.timeHorizon || 'short_term',
          targetDate: goal.targetDate || '',
          category: goal.category || 'Personal',
          progress: Number(goal.progress) || 0,
          linkedProjects: goal.linkedProjects || [],
          linkedHabits: goal.linkedHabits || [],
          milestones: goal.milestones || [],
          createdAt: new Date().toISOString()
        };
        s.goals = [newGoal, ...(s.goals || [])];
        toast.success(`Goal "${newGoal.title}" locked into horizon`, { icon: '🎯' });
      }),

      updateGoal: (id, updates) => set((s) => {
        s.goals = (s.goals || []).map(g => g.id === id ? { ...g, ...updates } : g);
        toast.success('Goal updated', { icon: '🎯' });
      }),

      deleteGoal: (id) => set((s) => {
        const found = (s.goals || []).find(g => g.id === id);
        s.goals = (s.goals || []).filter(g => g.id !== id);
        toast.success(`Goal "${found?.title || ''}" removed`, { icon: '🗑️' });
      }),

      addGoalMilestone: (goalId, title) => set((s) => {
        s.goals = (s.goals || []).map(g => {
          if (g.id === goalId) {
            const ms = g.milestones || [];
            return {
              ...g,
              milestones: [...ms, { id: `gm_${Date.now()}`, title, completed: false }]
            };
          }
          return g;
        });
      }),

      toggleGoalMilestone: (goalId, milestoneId) => set((s) => {
        s.goals = (s.goals || []).map(g => {
          if (g.id === goalId) {
            const updatedMs = (g.milestones || []).map(m => m.id === milestoneId ? { ...m, completed: !m.completed } : m);
            const doneCount = updatedMs.filter(m => m.completed).length;
            const progress = updatedMs.length > 0 ? Math.round((doneCount / updatedMs.length) * 100) : g.progress;
            return { ...g, milestones: updatedMs, progress };
          }
          return g;
        });
      }),

      calculateGoalProgress: (goalId) => {
        const state = get();
        const goal = (state.goals || []).find(g => g.id === goalId);
        if (!goal) return 0;
        if (goal.milestones && goal.milestones.length > 0) {
          const completed = goal.milestones.filter(m => m.completed).length;
          return Math.round((completed / goal.milestones.length) * 100);
        }
        return goal.progress || 0;
      },

      // 3. Second Brain Actions
      addBrainItem: (item) => set((s) => {
        const newItem = {
          id: item.id || `brain_${Date.now()}`,
          title: item.title || 'Untitled Note',
          content: item.content || '',
          type: item.type || 'note',
          tags: Array.isArray(item.tags) ? item.tags : (item.tags ? [item.tags] : []),
          url: item.url || '',
          pinned: !!item.pinned,
          createdAt: new Date().toISOString()
        };
        s.secondBrain = [newItem, ...(s.secondBrain || [])];
        toast.success(`Knowledge node "${newItem.title}" stored`, { icon: '🧠' });
      }),

      updateBrainItem: (id, updates) => set((s) => {
        s.secondBrain = (s.secondBrain || []).map(b => b.id === id ? { ...b, ...updates } : b);
        toast.success('Knowledge node updated', { icon: '🧠' });
      }),

      deleteBrainItem: (id) => set((s) => {
        s.secondBrain = (s.secondBrain || []).filter(b => b.id !== id);
        toast.success('Node removed from Second Brain', { icon: '🗑️' });
      }),

      togglePinBrainItem: (id) => set((s) => {
        s.secondBrain = (s.secondBrain || []).map(b => b.id === id ? { ...b, pinned: !b.pinned } : b);
      }),

      addJarvisMemory: (key, value) => set((s) => {
        const mem = {
          id: `mem_${Date.now()}`,
          key: key.toLowerCase().trim().replace(/\s+/g, '_'),
          value,
          approved: true,
          createdAt: new Date().toISOString()
        };
        s.jarvisLongTermMemory = [mem, ...(s.jarvisLongTermMemory || []).filter(m => m.key !== mem.key)];
        toast.success(`JARVIS memory established: ${key}`, { icon: '🤖' });
      }),

      deleteJarvisMemory: (id) => set((s) => {
        s.jarvisLongTermMemory = (s.jarvisLongTermMemory || []).filter(m => m.id !== id);
        toast.success('Memory purged', { icon: '🧹' });
      }),

      // 4. Learning & Study Centre Actions
      addCourse: (course) => set((s) => {
        const newCourse = {
          id: course.id || `course_${Date.now()}`,
          title: course.title || 'Untitled Course',
          subject: course.subject || 'General',
          instructor: course.instructor || '',
          totalHours: Number(course.totalHours) || 10,
          completedHours: Number(course.completedHours) || 0,
          topics: course.topics || [],
          notes: course.notes || '',
          nextRevisionDate: course.nextRevisionDate || today(),
          createdAt: new Date().toISOString()
        };
        s.courses = [newCourse, ...(s.courses || [])];
        toast.success(`Course "${newCourse.title}" catalogued`, { icon: '📚' });
      }),

      updateCourse: (id, updates) => set((s) => {
        s.courses = (s.courses || []).map(c => c.id === id ? { ...c, ...updates } : c);
        toast.success('Course record updated', { icon: '📚' });
      }),

      deleteCourse: (id) => set((s) => {
        s.courses = (s.courses || []).filter(c => c.id !== id);
        toast.success('Course removed', { icon: '🗑️' });
      }),

      toggleCourseTopic: (courseId, topicId) => set((s) => {
        s.courses = (s.courses || []).map(c => {
          if (c.id === courseId) {
            const updatedTopics = (c.topics || []).map(t => t.id === topicId ? { ...t, completed: !t.completed } : t);
            return { ...c, topics: updatedTopics };
          }
          return c;
        });
      }),

      logStudySession: (session) => set((s) => {
        const dur = Number(session.durationMinutes) || 30;
        const newSession = {
          id: `sess_${Date.now()}`,
          courseId: session.courseId || '',
          subject: session.subject || 'General',
          durationMinutes: dur,
          topicsCovered: session.topicsCovered || '',
          date: session.date || today(),
          notes: session.notes || '',
          createdAt: new Date().toISOString()
        };
        s.studySessions = [newSession, ...(s.studySessions || [])];
        if (session.courseId) {
          s.courses = (s.courses || []).map(c => {
            if (c.id === session.courseId) {
              const addedHours = Math.round((dur / 60) * 10) / 10;
              return { ...c, completedHours: Math.min(c.totalHours, (c.completedHours || 0) + addedHours) };
            }
            return c;
          });
        }
        toast.success(`Logged ${dur}m study session`, { icon: '⏱️' });
      }),

      // 5. Time Intelligence Selectors
      getTimeIntelligenceMetrics: (daysCount = 7) => {
        const state = get();
        const dates = [];
        for (let i = 0; i < daysCount; i++) {
          dates.push(format(subDays(new Date(), i), 'yyyy-MM-dd'));
        }

        // Planned time from tasks (state.tasks is keyed by 'YYYY-MM-DD')
        const rawTasks = state.tasks || {};
        const relevantTasks = Array.isArray(rawTasks)
          ? rawTasks.filter(t => t && dates.includes(t.date))
          : dates.flatMap(d => Array.isArray(rawTasks[d]) ? rawTasks[d] : []);

        const plannedMinutes = relevantTasks.reduce(
          (acc, t) => acc + (Number(t.estimatedTime) || Number(t.estimatedMinutes) || 30),
          0
        );
        
        // Actual focus minutes from completed pomodoro history (sessions is a numeric count)
        const pomodoroHistory = Array.isArray(state.pomodoro?.history)
          ? state.pomodoro.history
          : [];
        const pomodoroMinutes = pomodoroHistory
          .filter(sess => {
            const sessDate = sess?.date || (sess?.completedAt ? String(sess.completedAt).slice(0, 10) : '');
            return dates.includes(sessDate) && sess?.mode !== 'short-break' && sess?.mode !== 'long-break';
          })
          .reduce((acc, sess) => acc + (Number(sess.duration) || Number(state.settings?.pomodoroFocus) || 25), 0);
        
        // Study minutes
        const studyMinutes = (Array.isArray(state.studySessions) ? state.studySessions : [])
          .filter(sess => sess && dates.includes(sess.date))
          .reduce((acc, sess) => acc + (Number(sess.durationMinutes) || 0), 0);

        const actualMinutes = pomodoroMinutes + studyMinutes;

        // Breakdown by category
        const categoryMap = {};
        relevantTasks.forEach(t => {
          const cat = t.category || 'Other';
          const mins = Number(t.estimatedTime) || Number(t.estimatedMinutes) || 30;
          categoryMap[cat] = (categoryMap[cat] || 0) + mins;
        });

        const categoryBreakdown = Object.entries(categoryMap).map(([category, minutes]) => ({
          category,
          minutes,
          percentage: plannedMinutes > 0 ? Math.round((minutes / plannedMinutes) * 100) : 0
        }));

        const efficiency = plannedMinutes > 0 ? Math.round((actualMinutes / plannedMinutes) * 100) : (actualMinutes > 0 ? 100 : 0);

        return {
          plannedMinutes,
          actualMinutes,
          pomodoroMinutes,
          studyMinutes,
          efficiency: Math.min(200, efficiency),
          categoryBreakdown,
          workloadStatus: plannedMinutes > 8 * 60 * daysCount ? 'Heavy' : plannedMinutes > 4 * 60 * daysCount ? 'Optimal' : 'Light'
        };
      },

      // 6. Automation Engine Actions
      addAutomation: (auto) => set((s) => {
        const newAuto = {
          id: auto.id || `auto_${Date.now()}`,
          name: auto.name || 'Untitled Automation',
          triggerType: auto.triggerType || 'schedule',
          triggerConfig: auto.triggerConfig || {},
          actionType: auto.actionType || 'apply_routines',
          actionPayload: auto.actionPayload || {},
          enabled: auto.enabled !== false,
          lastRun: null,
          runHistory: []
        };
        s.automations = [newAuto, ...(s.automations || [])];
        toast.success(`Automation "${newAuto.name}" primed`, { icon: '⚡' });
      }),

      updateAutomation: (id, updates) => set((s) => {
        s.automations = (s.automations || []).map(a => a.id === id ? { ...a, ...updates } : a);
        toast.success('Automation updated', { icon: '⚡' });
      }),

      deleteAutomation: (id) => set((s) => {
        s.automations = (s.automations || []).filter(a => a.id !== id);
        toast.success('Automation decommissioned', { icon: '🗑️' });
      }),

      toggleAutomation: (id) => set((s) => {
        s.automations = (s.automations || []).map(a => a.id === id ? { ...a, enabled: !a.enabled } : a);
      }),

      executeAutomation: async (id) => {
        const state = get();
        const auto = (state.automations || []).find(a => a.id === id);
        if (!auto) return { success: false, error: 'Automation not found' };

        const runRecord = {
          timestamp: new Date().toISOString(),
          status: 'success',
          summary: ''
        };

        try {
          if (auto.actionType === 'apply_routines') {
            state.applyRoutinesToDate(today());
            runRecord.summary = 'Routines synchronized for today';
          } else if (auto.actionType === 'log_water') {
            const glasses = auto.actionPayload?.glasses || 1;
            for (let g = 0; g < glasses; g++) {
              state.logWater(today());
            }
            runRecord.summary = `Logged ${glasses} glass(es) of water`;
          } else if (auto.actionType === 'add_task') {
            state.addTask({
              title: auto.actionPayload?.title || 'Automated Task',
              date: today(),
              priority: auto.actionPayload?.priority || 'Medium',
              category: auto.actionPayload?.category || 'General'
            });
            runRecord.summary = `Generated automated task: ${auto.actionPayload?.title || 'Automated Task'}`;
          }

          set((s) => {
            s.automations = (s.automations || []).map(a => {
              if (a.id === id) {
                const history = [runRecord, ...(a.runHistory || [])].slice(0, 10);
                return { ...a, lastRun: new Date().toISOString(), runHistory: history };
              }
              return a;
            });
          });

          toast.success(`Automation executed: ${auto.name}`, { icon: '⚡' });
          return { success: true, summary: runRecord.summary };
        } catch (err) {
          runRecord.status = 'failed';
          runRecord.summary = err.message;
          set((s) => {
            s.automations = (s.automations || []).map(a => a.id === id ? {
              ...a,
              lastRun: new Date().toISOString(),
              runHistory: [runRecord, ...(a.runHistory || [])].slice(0, 10)
            } : a);
          });
          toast.error(`Automation failed: ${err.message}`);
          return { success: false, error: err.message };
        }
      },

      // 7. Custom Dashboard Builder Actions
      toggleDashboardWidget: (widgetId) => set((s) => {
        s.dashboardWidgets = (s.dashboardWidgets || []).map(w => w.id === widgetId ? { ...w, visible: !w.visible } : w);
      }),

      reorderDashboardWidgets: (widgets) => set((s) => {
        s.dashboardWidgets = widgets;
      }),

      resetDashboardLayout: () => set((s) => {
        s.dashboardWidgets = defaultState.dashboardWidgets;
        toast.success('Dashboard layout restored to tactical default', { icon: '🔄' });
      }),

      // 8. Backup & Restore System
      exportAllData: () => {
        const state = get();
        const exportPayload = {
          version: '2.0.0',
          exportedAt: new Date().toISOString(),
          appName: 'TaskBar OS',
          data: {
            tasks: state.tasks,
            projects: state.projects,
            goals: state.goals,
            habits: state.habits,
            habitLogs: state.habitLogs,
            routines: state.routines,
            secondBrain: state.secondBrain,
            courses: state.courses,
            studySessions: state.studySessions,
            workouts: state.workouts,
            exerciseLibrary: state.exerciseLibrary,
        gymProgramVersion: state.gymProgramVersion,
        gymSchedule: state.gymSchedule,
            dietEntries: state.dietEntries,
            customFoods: state.customFoods,
            waterLogs: state.waterLogs,
            moodLogs: state.moodLogs,
            quickNotes: state.quickNotes,
            missionNotes: state.missionNotes,
            pomodoro: state.pomodoro,
            automations: state.automations,
            settings: state.settings,
            dashboardWidgets: state.dashboardWidgets
          }
        };
        const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `taskbar_os_backup_${format(new Date(), 'yyyyMMdd_HHmm')}.json`;
        a.click();
        URL.revokeObjectURL(url);

        set((s) => {
          s.backupHistory = [
            { id: `bk_${Date.now()}`, type: 'export', timestamp: new Date().toISOString(), status: 'success' },
            ...(s.backupHistory || [])
          ].slice(0, 20);
        });

        toast.success('System state backup exported successfully', { icon: '📦' });
      },

      importValidatedBackup: (backupJson) => {
        try {
          if (!backupJson || !backupJson.data || typeof backupJson.data !== 'object') {
            throw new Error('Invalid TaskBar OS backup archive structure');
          }
          const { data } = backupJson;
          set((s) => {
            if (data.tasks && typeof data.tasks === 'object' && !Array.isArray(data.tasks)) s.tasks = data.tasks;
            if (Array.isArray(data.projects)) s.projects = data.projects;
            if (Array.isArray(data.goals)) s.goals = data.goals;
            if (Array.isArray(data.habits)) s.habits = data.habits;
            if (data.habitLogs && typeof data.habitLogs === 'object') s.habitLogs = data.habitLogs;
            if (Array.isArray(data.routines)) s.routines = data.routines;
            if (Array.isArray(data.secondBrain)) s.secondBrain = data.secondBrain;
            if (Array.isArray(data.courses)) s.courses = data.courses;
            if (Array.isArray(data.studySessions)) s.studySessions = data.studySessions;
            if (data.workouts && typeof data.workouts === 'object' && !Array.isArray(data.workouts)) s.workouts = data.workouts;
            if (Array.isArray(data.exerciseLibrary)) s.exerciseLibrary = data.exerciseLibrary;
            if (data.dietEntries && typeof data.dietEntries === 'object') s.dietEntries = data.dietEntries;
            if (Array.isArray(data.customFoods)) s.customFoods = data.customFoods;
            if (data.waterLogs && typeof data.waterLogs === 'object') s.waterLogs = data.waterLogs;
            if (data.moodLogs && typeof data.moodLogs === 'object') s.moodLogs = data.moodLogs;
            if (data.quickNotes && typeof data.quickNotes === 'object' && !Array.isArray(data.quickNotes)) s.quickNotes = data.quickNotes;
            if (data.missionNotes && typeof data.missionNotes === 'object') s.missionNotes = data.missionNotes;
            if (data.pomodoro && typeof data.pomodoro === 'object') s.pomodoro = data.pomodoro;
            if (Array.isArray(data.automations)) s.automations = data.automations;
            if (data.settings && typeof data.settings === 'object') s.settings = { ...s.settings, ...data.settings };
            if (Array.isArray(data.dashboardWidgets)) s.dashboardWidgets = data.dashboardWidgets;

            s.backupHistory = [
              { id: `bk_${Date.now()}`, type: 'import', timestamp: new Date().toISOString(), status: 'success' },
              ...(s.backupHistory || [])
            ].slice(0, 20);
          });

          if (typeof get().syncFirestore === 'function') get().syncFirestore();
          toast.success('Backup archive restored and synchronized', { icon: '✅' });
          return { success: true };
        } catch (err) {
          toast.error(`Import failed: ${err.message}`, { icon: '❌' });
          return { success: false, error: err.message };
        }
      },

      // 9. Voice Settings
      setVoiceSettings: (updates) => set((s) => {
        const normalized = { ...updates };
        if (updates.voiceOutputEnabled !== undefined && updates.voiceEnabled === undefined) {
          normalized.voiceEnabled = updates.voiceOutputEnabled;
        } else if (updates.voiceEnabled !== undefined && updates.voiceOutputEnabled === undefined) {
          normalized.voiceOutputEnabled = updates.voiceEnabled;
        }
        s.voiceSettings = { ...s.voiceSettings, ...normalized };
      }),
      updateVoiceSettings: (updates) => {
        get().setVoiceSettings(updates);
      },

      // --- 10. DIARY OS ACTIONS ---
      addDiaryEntry: (entryData) => {
        let createdEntry = null;
        set((s) => {
          const textMetrics = calculateTextMetrics(entryData.content || '');
          const newEntry = {
            id: entryData.id || `diary_${uuidv4()}`,
            userId: s.user?.uid || 'local_user',
            title: (entryData.title || '').trim() || 'Untitled Diary Entry',
            content: entryData.content || '',
            date: entryData.date || format(new Date(), 'yyyy-MM-dd'),
            time: entryData.time || format(new Date(), 'HH:mm'),
            createdAt: entryData.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            categoryId: entryData.categoryId || 'daily_journal',
            category: entryData.category || s.diaryCategories.find(c => c.id === entryData.categoryId)?.name || 'Daily Journal',
            tags: Array.isArray(entryData.tags) ? entryData.tags.map(t => t.trim().toLowerCase()).filter(Boolean) : [],
            mood: entryData.mood || null,
            favorite: Boolean(entryData.favorite),
            pinned: Boolean(entryData.pinned),
            isDraft: Boolean(entryData.isDraft),
            privateNotes: entryData.privateNotes || '',
            reflectionAnswers: entryData.reflectionAnswers || {},
            linkedRecords: entryData.linkedRecords || {},
            wordCount: textMetrics.wordCount,
            charCount: textMetrics.charCount,
            readingTimeMinutes: textMetrics.readingTimeMinutes
          };

          s.diaryEntries = [newEntry, ...(s.diaryEntries || [])];
          if (s.diaryDraft && s.diaryDraft.id === newEntry.id) {
            s.diaryDraft = null;
          }
          createdEntry = newEntry;
          toast.success(newEntry.isDraft ? 'Draft saved' : 'Diary entry preserved', { icon: '📖' });
        });
        return createdEntry;
      },

      updateDiaryEntry: (id, updates) => set((s) => {
        const idx = (s.diaryEntries || []).findIndex(e => e.id === id);
        if (idx === -1) return;
        const current = s.diaryEntries[idx];
        const updatedContent = updates.content !== undefined ? updates.content : current.content;
        const textMetrics = calculateTextMetrics(updatedContent || '');
        
        let categoryName = current.category;
        if (updates.categoryId && updates.categoryId !== current.categoryId) {
          categoryName = updates.category || s.diaryCategories.find(c => c.id === updates.categoryId)?.name || categoryName;
        }

        s.diaryEntries[idx] = {
          ...current,
          ...updates,
          category: categoryName,
          wordCount: textMetrics.wordCount,
          charCount: textMetrics.charCount,
          readingTimeMinutes: textMetrics.readingTimeMinutes,
          updatedAt: new Date().toISOString()
        };
        toast.success('Diary entry updated', { icon: '✍️' });
      }),

      deleteDiaryEntry: (id) => set((s) => {
        s.diaryEntries = (s.diaryEntries || []).filter(e => e.id !== id);
        toast.success('Diary entry removed', { icon: '🗑️' });
      }),

      saveDiaryDraft: (draft) => set((s) => {
        s.diaryDraft = {
          ...draft,
          updatedAt: new Date().toISOString()
        };
      }),

      clearDiaryDraft: () => set((s) => {
        s.diaryDraft = null;
      }),

      toggleFavoriteDiary: (id) => set((s) => {
        const entry = (s.diaryEntries || []).find(e => e.id === id);
        if (entry) {
          entry.favorite = !entry.favorite;
          entry.updatedAt = new Date().toISOString();
        }
      }),

      togglePinDiary: (id) => set((s) => {
        const entry = (s.diaryEntries || []).find(e => e.id === id);
        if (entry) {
          entry.pinned = !entry.pinned;
          entry.updatedAt = new Date().toISOString();
        }
      }),

      addDiaryCategory: (cat) => set((s) => {
        const newCat = {
          id: cat.id || `cat_${uuidv4().slice(0, 8)}`,
          name: cat.name.trim(),
          icon: cat.icon || 'BookOpen',
          color: cat.color || '#3b82f6',
          isSystem: false,
          description: cat.description || ''
        };
        s.diaryCategories = [...(s.diaryCategories || DEFAULT_DIARY_CATEGORIES), newCat];
        toast.success(`Category "${newCat.name}" created`, { icon: '🏷️' });
      }),

      updateDiaryCategory: (id, updates) => set((s) => {
        const idx = (s.diaryCategories || []).findIndex(c => c.id === id);
        if (idx !== -1) {
          s.diaryCategories[idx] = { ...s.diaryCategories[idx], ...updates };
          if (updates.name) {
            (s.diaryEntries || []).forEach(e => {
              if (e.categoryId === id) e.category = updates.name;
            });
          }
          toast.success('Category updated', { icon: '🏷️' });
        }
      }),

      deleteDiaryCategory: (id) => set((s) => {
        const cat = (s.diaryCategories || []).find(c => c.id === id);
        if (cat?.isSystem) {
          toast.error('System categories cannot be deleted');
          return;
        }
        s.diaryCategories = (s.diaryCategories || []).filter(c => c.id !== id);
        (s.diaryEntries || []).forEach(e => {
          if (e.categoryId === id) {
            e.categoryId = 'daily_journal';
            e.category = 'Daily Journal';
          }
        });
        toast.success('Category deleted, entries safely moved to Daily Journal', { icon: '🏷️' });
      }),

      updateReflectionPrompts: (prompts) => set((s) => {
        s.diaryReflectionPrompts = prompts;
        toast.success('Reflection prompts updated', { icon: '✨' });
      }),

      syncFirestore: async () => {
        const { user, ownerUid, syncLocked, isDataLoaded } = get();
        if (!user || syncLocked || !isDataLoaded) return;
        if (ownerUid && ownerUid !== user.uid) return;
        
        const state = get();
        
        // --- DATA SANITIZATION LAYER ---
        // Prevents Firestore crashes by removing circular refs, NaN, and undefined
        const sanitize = (val) => {
          try {
            return JSON.parse(JSON.stringify(val, (k, v) => {
              if (typeof v === 'number' && isNaN(v)) return 0;
              if (v === undefined) return null;
              return v;
            }));
          } catch (e) {
            console.error("Sanitization Error:", e);
            return null;
          }
        };

        const dataToSync = sanitize({
          theme: state.theme,
          tasks: state.tasks,
          submittedDays: state.submittedDays,
          analytics: state.analytics,
          gamification: state.gamification,
          pomodoro: state.pomodoro,
          journal: state.journal,
          settings: state.settings,
          routines: state.routines,
          appliedRoutines: state.appliedRoutines,
          dismissedRoutines: state.dismissedRoutines,
          waterLogs: state.waterLogs,
          waterGoal: state.waterGoal,
          waterSchedule: state.waterSchedule,
          waterCompletions: state.waterCompletions,
          moodLogs: state.moodLogs,
          quickNotes: state.quickNotes,
          dailyFocus: state.dailyFocus,
          missionNotes: state.missionNotes,
          workouts: state.workouts,
          exerciseLibrary: state.exerciseLibrary,
          personalRecords: state.personalRecords,
          bodyMetrics: state.bodyMetrics,
          gymSchedule: state.gymSchedule,
          gymScheduleEnabled: state.gymScheduleEnabled,
          gymProgramVersion: state.gymProgramVersion,
          activeTimer: state.activeTimer,
          achievements: state.achievements,
          sleepLogs: state.sleepLogs,
          sleepSession: state.sleepSession,
          isSleeping: state.isSleeping,
          energyLogs: state.energyLogs,
          dietEntries: state.dietEntries,
          customFoods: state.customFoods,
          savedMeals: state.savedMeals,
          recipes: state.recipes,
          favoriteFoods: state.favoriteFoods,
          dietGoals: state.dietGoals,
        nutritionPreferences: state.nutritionPreferences,
          walkingLogs: state.walkingLogs,
          habits: state.habits,
          habitLogs: state.habitLogs,
          projects: state.projects,
          goals: state.goals,
          secondBrain: state.secondBrain,
          jarvisLongTermMemory: state.jarvisLongTermMemory,
          courses: state.courses,
          studySessions: state.studySessions,
          automations: state.automations,
          dashboardWidgets: state.dashboardWidgets,
          backupHistory: state.backupHistory,
          voiceSettings: state.voiceSettings,
          diaryEntries: state.diaryEntries,
          diaryCategories: state.diaryCategories,
          diaryDraft: state.diaryDraft,
          diaryReflectionPrompts: state.diaryReflectionPrompts
        });

        if (!dataToSync) return;

        try {
          await setDoc(doc(db, "users", user.uid, "data", "state_v4"), dataToSync);
          set({ lastSyncTimestamp: new Date().toISOString(), pendingSync: false, syncError: null });
        } catch (err) {
          console.error("Firestore Sync Error:", err);
          set({ syncError: err.message || 'Sync failed', pendingSync: true });
        }
      },

      loadUserData: async (uid) => {
        set({ syncLocked: true, isDataLoaded: false, syncError: null });
        try {
          // Safety timeout: never hang indefinitely on Firestore cloud handshake
          const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Cloud sync timeout (offline/slow connection)')), 3500)
          );

          const fetchPromise = (async () => {
            const userRef = doc(db, "users", uid);
            const userSnap = await getDoc(userRef);
            let profile = {};
            if (userSnap.exists()) {
              profile = userSnap.data();
            }

            const stateRef = doc(db, "users", uid, "data", "state_v4");
            const stateSnap = await getDoc(stateRef);
            return { profile, stateSnap };
          })();

          const { profile, stateSnap } = await Promise.race([fetchPromise, timeoutPromise]);
          
          if (stateSnap && stateSnap.exists()) {
            const cloudData = stateSnap.data();
            set((s) => { 
              const mergedState = { 
                ...defaultState, 
                ...cloudData, 
                user: { ...s.user, ...profile }, 
                authLoading: false, 
                syncLocked: false,
                isDataLoaded: true,
                syncError: null
              };
              // DATA INTEGRITY GUARD: Force object structure for metrics
              if (Array.isArray(mergedState.bodyMetrics)) mergedState.bodyMetrics = {};
              if (Array.isArray(mergedState.missionNotes)) mergedState.missionNotes = {};
              if (typeof mergedState.dailyFocus === 'string') mergedState.dailyFocus = {};
              if (!mergedState.sleepLogs || typeof mergedState.sleepLogs !== 'object' || Array.isArray(mergedState.sleepLogs)) mergedState.sleepLogs = {};
              if (!mergedState.energyLogs || typeof mergedState.energyLogs !== 'object' || Array.isArray(mergedState.energyLogs)) mergedState.energyLogs = {};
              if (!mergedState.quickNotes || typeof mergedState.quickNotes !== 'object' || Array.isArray(mergedState.quickNotes)) mergedState.quickNotes = {};
              
              // STALE TIMER GUARD: Clear activeTimer if older than 6 hours
              if (mergedState.activeTimer && mergedState.activeTimer.startTime) {
                const timerAge = Date.now() - mergedState.activeTimer.startTime;
                const SIX_HOURS = 6 * 60 * 60 * 1000;
                if (timerAge > SIX_HOURS) {
                  console.warn('[Neural OS] Stale timer detected and cleared:', mergedState.activeTimer);
                  mergedState.activeTimer = null;
                }
              }

              // THOR VOL. 2 PROGRAM MIGRATION: Upgrade old persisted schedule, default library & unstarted daily workouts
              const needsGymUpgrade = mergedState.gymProgramVersion !== GYM_PROGRAM_VERSION || hasLegacySchedule(mergedState.gymSchedule);
              if (needsGymUpgrade || !Array.isArray(mergedState.exerciseLibrary) || mergedState.exerciseLibrary.length === 0) {
                const customExercises = Array.isArray(mergedState.exerciseLibrary)
                  ? mergedState.exerciseLibrary.filter((ex) => ex && ex.custom)
                  : [];
                mergedState.exerciseLibrary = [...EXERCISE_LIBRARY_DEFAULT.map((ex) => ({ ...ex })), ...customExercises];
                if (needsGymUpgrade) {
                  mergedState.gymSchedule = JSON.parse(JSON.stringify(DEFAULT_SCHEDULE));
                }
                mergedState.gymProgramVersion = GYM_PROGRAM_VERSION;
              }
              if (mergedState.workouts && typeof mergedState.workouts === 'object') {
                const nextWorkouts = { ...mergedState.workouts };
                upgradeStaleWorkoutsInState(nextWorkouts, mergedState.gymSchedule || DEFAULT_SCHEDULE);
                mergedState.workouts = nextWorkouts;
              }

              // Keep user-scoped ownership pinned to this Firebase UID
              mergedState.ownerUid = uid;
              // Reconcile XP ledger & sync achievements across both slices
              const tmpState = mergedState;
              ensureGamification(tmpState);
              syncAchievementsCollections(tmpState);
              reconcileStateGamification(tmpState);

              Object.assign(s, mergedState); 
            });
          } else {
            // First time user or fresh account: NEVER leak previous user's localStorage data!
            // Always seed the default THOR Vol. 2 workout plan & 42-exercise library.
            set((s) => {
              resetUserDataToFresh(s);
              const todayStr = today();
              const dow = new Date(todayStr + 'T12:00:00').getDay();
              const todaySched = DEFAULT_SCHEDULE[dow];
              if (todaySched && todaySched.exercises?.length > 0) {
                s.workouts[todayStr] = buildWorkoutFromSchedule(todayStr, todaySched);
              }
              s.ownerUid = uid;
              s.user = { ...s.user, ...profile, uid };
              s.syncLocked = false;
              s.isDataLoaded = true;
              s.authLoading = false;
              s.syncError = null;
            });
          }
        } catch (err) {
          console.warn("Load User Data fallback to local:", err.message);
          // Only keep local cache if it explicitly belongs to THIS user UID
          set((s) => {
            if (s.ownerUid !== uid) {
              resetUserDataToFresh(s);
              s.ownerUid = uid;
            } else {
              reconcileStateGamification(s);
            }
            s.authLoading = false;
            s.isDataLoaded = true;
            s.syncLocked = false;
            s.syncError = null;
          });
        }
      },

      bypassSync: () => set((s) => {
        s.isDataLoaded = true;
        s.syncLocked = true; // Protect cloud state while running in local cache bypass mode
        s.syncError = null;
      }),

      setCalendarEvents: (events) => set((s) => { s.calendarEvents = events; }),
      setCalendarSyncStatus: (status) => set((s) => { s.calendarSyncStatus = { ...s.calendarSyncStatus, ...status }; }),
      updateIntegrationPermissions: (perms) => set((s) => { s.integrationPermissions = { ...s.integrationPermissions, ...perms }; }),
      recordToolExecution: (entry) => set((s) => {
        const item = {
          id: `tool_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
          timestamp: new Date().toISOString(),
          ...entry
        };
        s.toolExecutionHistory = [item, ...(s.toolExecutionHistory || []).slice(0, 49)];
      }),
      addCalendarEvent: (event) => set((s) => {
        s.calendarEvents = [event, ...(s.calendarEvents || [])];
      }),
      updateCalendarEvent: (id, updates) => set((s) => {
        const idx = (s.calendarEvents || []).findIndex(e => e.id === id);
        if (idx !== -1) {
          s.calendarEvents[idx] = { ...s.calendarEvents[idx], ...updates };
        }
      }),
      removeCalendarEvent: (id) => set((s) => {
        s.calendarEvents = (s.calendarEvents || []).filter(e => e.id !== id);
      }),

      resetAccount: async () => {
        cancelPendingSync();
        set((s) => {
          const keepUser = s.user;
          const keepOwnerUid = s.ownerUid;
          const keepTheme = s.theme;
          const keepSettings = s.settings;
          resetUserDataToFresh(s);
          s.user = keepUser;
          s.ownerUid = keepOwnerUid;
          s.theme = keepTheme;
          s.settings = keepSettings;
          s.isDataLoaded = true;
          s.syncLocked = false;
        });
        await get().syncFirestore();
      },
    })),
    {
      name: 'taskbar-os-storage-v4',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ 
        ownerUid: state.ownerUid,
        theme: state.theme,
        settings: state.settings,
        sidebarCollapsed: state.sidebarCollapsed,
        currentPage: state.currentPage,
        isSleeping: state.isSleeping,
        sleepSession: state.sleepSession,
        // We persist these as a secondary safety layer, but cloud is primary
        tasks: state.tasks,
        routines: state.routines,
        appliedRoutines: state.appliedRoutines,
        dismissedRoutines: state.dismissedRoutines,
        habits: state.habits,
        habitLogs: state.habitLogs,
        workouts: state.workouts,
        achievements: state.achievements,
        personalRecords: state.personalRecords,
        gamification: state.gamification,
        waterSchedule: state.waterSchedule,
        exerciseLibrary: state.exerciseLibrary,
        gymProgramVersion: state.gymProgramVersion,
        gymSchedule: state.gymSchedule,
        sleepLogs: state.sleepLogs,
        energyLogs: state.energyLogs,
        bodyMetrics: state.bodyMetrics,
        missionNotes: state.missionNotes,
        dailyFocus: state.dailyFocus,
        quickNotes: state.quickNotes,
        dietEntries: state.dietEntries,
        customFoods: state.customFoods,
        savedMeals: state.savedMeals,
        recipes: state.recipes,
        favoriteFoods: state.favoriteFoods,
        dietGoals: state.dietGoals,
        nutritionPreferences: state.nutritionPreferences,
        walkingLogs: state.walkingLogs,
        pomodoro: state.pomodoro,
        projects: state.projects,
        goals: state.goals,
        secondBrain: state.secondBrain,
        jarvisLongTermMemory: state.jarvisLongTermMemory,
        courses: state.courses,
        studySessions: state.studySessions,
        automations: state.automations,
        dashboardWidgets: state.dashboardWidgets,
        backupHistory: state.backupHistory,
        voiceSettings: state.voiceSettings,
        calendarEvents: state.calendarEvents,
        calendarSyncStatus: state.calendarSyncStatus,
        integrationPermissions: state.integrationPermissions,
        toolExecutionHistory: state.toolExecutionHistory,
        diaryEntries: state.diaryEntries,
        diaryCategories: state.diaryCategories,
        diaryDraft: state.diaryDraft,
        diaryReflectionPrompts: state.diaryReflectionPrompts,
        lastSyncTimestamp: state.lastSyncTimestamp
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        const applyMigration = () => {
          useStore.setState((s) => {
            const needsGymUpgrade = s.gymProgramVersion !== GYM_PROGRAM_VERSION || hasLegacySchedule(s.gymSchedule);
            if (needsGymUpgrade || !Array.isArray(s.exerciseLibrary) || s.exerciseLibrary.length === 0) {
              const customExercises = Array.isArray(s.exerciseLibrary)
                ? s.exerciseLibrary.filter((ex) => ex && ex.custom)
                : [];
              s.exerciseLibrary = [...EXERCISE_LIBRARY_DEFAULT.map((ex) => ({ ...ex })), ...customExercises];
              if (needsGymUpgrade) {
                s.gymSchedule = JSON.parse(JSON.stringify(DEFAULT_SCHEDULE));
              }
              s.gymProgramVersion = GYM_PROGRAM_VERSION;
            }
            upgradeStaleWorkoutsInState(s.workouts, s.gymSchedule || DEFAULT_SCHEDULE);
            syncAchievementsCollections(s);
            reconcileStateGamification(s);
          });
          useStore.getState().setHasHydrated(true);
        };
        if (typeof queueMicrotask === 'function') {
          queueMicrotask(applyMigration);
        } else {
          setTimeout(applyMigration, 0);
        }
      },
    }
  )
);

// --- NEURAL PULSE: GLOBAL SYNC OBSERVER ---
useStore.subscribe((state) => {
  if (!state.user || state.syncLocked || !state.isDataLoaded) return;
  if (state.ownerUid && state.ownerUid !== state.user.uid) return;
  if (syncTimeout) clearTimeout(syncTimeout);
  syncTimeout = setTimeout(() => {
    state.syncFirestore();
  }, 1000); 
});
