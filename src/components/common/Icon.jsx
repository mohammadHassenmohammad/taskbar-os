import React, { memo } from 'react';
import { Icon as IconifyIcon, addCollection } from '@iconify/react';
import iconBundle from './iconBundle.json';

// Initialize offline icon collections once at module evaluation time
try {
  if (iconBundle.lucide) {
    addCollection(iconBundle.lucide);
  }
  if (iconBundle.tabler) {
    addCollection(iconBundle.tabler);
  }
} catch (err) {
  console.warn('[Iconify] Pre-bundled collection initialization notice:', err);
}

// Standardized sizing design system (Rule 5: Professional Design Requirements)
// Small inline icons: 14–16px
// Standard interface icons: 18–20px
// Sidebar icons: 19–21px
// Large action icons: 22–24px
const SIZE_MAP = {
  xs: 14,
  sm: 16,
  md: 18,
  sidebar: 20,
  lg: 24,
  xl: 32,
  '2xl': 40,
};

// High-confidence semantic mapping dictionary
const SEMANTIC_ICONS = {
  // Navigation & Core Modules
  dashboard: 'lucide:layout-dashboard',
  analytics: 'lucide:bar-chart-3',
  settings: 'lucide:settings',
  notifications: 'lucide:bell',
  bell: 'lucide:bell',
  search: 'lucide:search',
  delete: 'lucide:trash-2',
  trash: 'lucide:trash-2',
  edit: 'lucide:pencil',
  pencil: 'lucide:pencil',
  calendar: 'lucide:calendar',
  documents: 'lucide:file-text',
  security: 'lucide:shield-check',
  shield: 'lucide:shield',
  'shield-check': 'lucide:shield-check',
  'shield-alert': 'lucide:shield-alert',
  users: 'lucide:users',
  user: 'lucide:user',
  'user-check': 'lucide:user-check',
  'user-plus': 'lucide:user-plus',
  'user-x': 'lucide:user-x',
  ai: 'lucide:sparkles',
  sparkles: 'lucide:sparkles',
  bot: 'lucide:bot',
  home: 'lucide:house',
  house: 'lucide:house',
  tasks: 'lucide:check-square',
  projects: 'lucide:folder-kanban',
  goals: 'lucide:target',
  habits: 'lucide:repeat',
  gym: 'lucide:dumbbell',
  workout: 'lucide:dumbbell',
  diet: 'lucide:utensils',
  nutrition: 'lucide:utensils',
  food: 'lucide:utensils',
  diary: 'lucide:book-open',
  notes: 'lucide:book-open',
  learning: 'lucide:graduation-cap',
  brain: 'lucide:brain',

  // Actions & Controls
  add: 'lucide:plus',
  plus: 'lucide:plus',
  minus: 'lucide:minus',
  close: 'lucide:x',
  cancel: 'lucide:x',
  x: 'lucide:x',
  check: 'lucide:check',
  save: 'lucide:save',
  filter: 'lucide:filter',
  refresh: 'lucide:refresh-cw',
  sync: 'lucide:refresh-cw',
  redo: 'lucide:redo',
  undo: 'lucide:undo',
  play: 'lucide:play',
  pause: 'lucide:pause',
  stop: 'lucide:square',
  timer: 'lucide:timer',
  clock: 'lucide:clock',

  // Status & Telemetry
  streak: 'lucide:flame',
  flame: 'lucide:flame',
  fire: 'lucide:flame',
  zap: 'lucide:zap',
  bolt: 'lucide:zap',
  energy: 'lucide:zap',
  water: 'lucide:droplets',
  hydration: 'lucide:droplets',
  droplets: 'lucide:droplets',
  steps: 'lucide:footprints',
  footprints: 'lucide:footprints',
  moon: 'lucide:moon',
  sleep: 'lucide:moon',
  sun: 'lucide:sun',
  scale: 'lucide:scale',
  weight: 'lucide:scale',
  heart: 'lucide:heart',
  activity: 'lucide:activity',
  award: 'lucide:award',
  trophy: 'lucide:trophy',
  star: 'lucide:star',
  crown: 'lucide:crown',
  sword: 'lucide:sword',
  sprout: 'lucide:sprout',
  leaf: 'lucide:leaf',

  // Feedback states
  success: 'lucide:circle-check',
  warning: 'lucide:triangle-alert',
  error: 'lucide:circle-x',
  info: 'lucide:info',
  help: 'lucide:circle-help',
  loading: 'lucide:loader-2',

  // Lucide PascalCase standard name aliases
  AlertCircle: 'lucide:circle-alert',
  AlertTriangle: 'lucide:triangle-alert',
  CheckCircle: 'lucide:circle-check',
  CheckCircle2: 'lucide:circle-check-big',
  HelpCircle: 'lucide:circle-help',
  XCircle: 'lucide:circle-x',
  Edit2: 'lucide:pencil',
  Edit3: 'lucide:pen-line',
  Home: 'lucide:house',
  Columns: 'lucide:columns-3',
  Sliders: 'lucide:sliders-horizontal',
  SlidersHorizontal: 'lucide:sliders-horizontal',
  Trash2: 'lucide:trash-2',
  CheckSquare: 'lucide:check-square',
  LayoutDashboard: 'lucide:layout-dashboard',
  FolderKanban: 'lucide:folder-kanban',
  GraduationCap: 'lucide:graduation-cap',
  BookOpen: 'lucide:book-open',
  BarChart2: 'lucide:bar-chart-2',
  BarChart3: 'lucide:bar-chart-3',
  PieChart: 'lucide:pie-chart',
  ShieldCheck: 'lucide:shield-check',
  ShieldAlert: 'lucide:shield-alert',
  UserCheck: 'lucide:user-check',
  UserPlus: 'lucide:user-plus',
  UserX: 'lucide:user-x',
  RotateCcw: 'lucide:rotate-ccw',
  RefreshCw: 'lucide:refresh-cw',
  ChevronDown: 'lucide:chevron-down',
  ChevronUp: 'lucide:chevron-up',
  ChevronLeft: 'lucide:chevron-left',
  ChevronRight: 'lucide:chevron-right',
  ArrowLeft: 'lucide:arrow-left',
  ArrowRight: 'lucide:arrow-right',
  MoveRight: 'lucide:move-right',
  FileText: 'lucide:file-text',
  MessageSquare: 'lucide:message-square',
  HardDrive: 'lucide:hard-drive',
  LayoutGrid: 'lucide:layout-grid',
  TrendingUp: 'lucide:trending-up',
  ToggleLeft: 'lucide:toggle-left',
  ToggleRight: 'lucide:toggle-right',
  SkipForward: 'lucide:skip-forward',
  Volume2: 'lucide:volume-2',
  VolumeX: 'lucide:volume-x',
  MicOff: 'lucide:mic-off',
  EyeOff: 'lucide:eye-off',
  GripVertical: 'lucide:grip-vertical',
  Maximize2: 'lucide:maximize-2',
  Minimize2: 'lucide:minimize-2',
  ExternalLink: 'lucide:external-link',
};

function resolveIconIdentifier(rawName) {
  if (!rawName) return 'lucide:help-circle';
  if (typeof rawName !== 'string') return 'lucide:help-circle';

  // Check semantic/alias map first
  if (SEMANTIC_ICONS[rawName]) {
    return SEMANTIC_ICONS[rawName];
  }

  // Already prefixed with collection (e.g. "lucide:check", "tabler:flame")
  if (rawName.includes(':')) {
    return rawName;
  }

  // Convert PascalCase to kebab-case
  const kebab = rawName
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase();

  if (SEMANTIC_ICONS[kebab]) {
    return SEMANTIC_ICONS[kebab];
  }

  // Default to Lucide collection
  return `lucide:${kebab}`;
}

export const Icon = memo(function Icon({
  icon,
  name,
  size = 'md',
  className = '',
  color,
  style = {},
  'aria-label': ariaLabel,
  'aria-hidden': ariaHidden,
  role,
  inline = false,
  ...rest
}) {
  const iconTarget = resolveIconIdentifier(icon || name);
  const resolvedSize = typeof size === 'string' && SIZE_MAP[size] ? SIZE_MAP[size] : size;
  const isHidden = ariaHidden !== undefined ? ariaHidden : !ariaLabel;

  try {
    return (
      <IconifyIcon
        icon={iconTarget}
        width={resolvedSize}
        height={resolvedSize}
        className={`taskbar-icon ${className}`.trim()}
        color={color}
        style={{
          display: 'inline-block',
          flexShrink: 0,
          verticalAlign: inline ? '-0.125em' : 'middle',
          transition: 'color 150ms ease',
          ...style,
        }}
        aria-hidden={isHidden}
        aria-label={ariaLabel}
        role={role || (isHidden ? 'presentation' : 'img')}
        {...rest}
      />
    );
  } catch (err) {
    console.warn(`[Iconify] Render fallback for icon "${iconTarget}":`, err);
    return (
      <span
        className={className}
        style={{
          display: 'inline-block',
          flexShrink: 0,
          borderRadius: '9999px',
          background: 'currentColor',
          opacity: 0.3,
          width: resolvedSize,
          height: resolvedSize,
          ...style,
        }}
        aria-hidden="true"
      />
    );
  }
});

export default Icon;

