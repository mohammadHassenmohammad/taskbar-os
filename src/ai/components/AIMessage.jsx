import React, { useState } from 'react';
import { Icon } from '../../components/common/Icon';
import { Bot, User, Copy, Check, Trash2, CheckCircle2, X, Sparkles, AlertTriangle, AlertCircle, FileText, CheckSquare, Repeat, Clock, Calendar } from '../../components/common/icons';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

export default function AIMessage({ message, onDelete, onApproveAction, onSelectOption }) {
  const [copied, setCopied] = useState(false);
  const [actionHandled, setActionHandled] = useState(false);
  const isAssistant = message.role === 'assistant';

  // Interactive field configurations for proposals
  const [selectedCategory, setSelectedCategory] = useState('Learning');
  const [selectedPriority, setSelectedPriority] = useState('Medium');
  const [selectedFrequency, setSelectedFrequency] = useState('daily');
  const [selectedTime, setSelectedTime] = useState('08:00 AM');

  const handleCopy = () => {
    navigator.clipboard.writeText(message.content);
    setCopied(true);
    toast.success('Copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  // Detect actionable suggestion in assistant message (tasks, focus, water, habits, notes, deletions)
  const extractActionProposal = (text) => {
    if (!text || !isAssistant || actionHandled) return null;

    // Check for explicit structured action block ```action ... ```
    const actionBlockMatch = text.match(/```(?:action|json)\s*\n([\s\S]*?)\n```/);
    if (actionBlockMatch) {
      try {
        const parsed = JSON.parse(actionBlockMatch[1]);
        if (parsed.action || parsed.type) {
          return {
            type: parsed.action || parsed.type,
            title: parsed.title || parsed.payload?.title || parsed.payload?.name || parsed.text || 'Action',
            payload: parsed.payload || parsed,
            risk: parsed.risk || (String(parsed.action || parsed.type).startsWith('delete') || String(parsed.action || parsed.type).startsWith('reset') ? 'consequential' : 'low'),
            warning: parsed.warning || (parsed.risk === 'consequential' ? 'This action is irreversible.' : null)
          };
        }
      } catch {}
    }

    // 1. Delete task (Consequential)
    const delTaskMatch = text.match(/(?:delete|remove)\s+task[:\s]+"([^"]+)"/i) ||
                         text.match(/Delete task[:\s]+([^\n.,]+)/i);
    if (delTaskMatch) {
      return {
        type: 'delete_task',
        title: delTaskMatch[1].trim(),
        risk: 'consequential',
        warning: 'This will permanently delete this mission.'
      };
    }

    // 1B. Delete routine protocol (Consequential)
    const delRoutineMatch = text.match(/(?:delete|remove)\s+routine[:\s]+"([^"]+)"/i) ||
                            text.match(/Delete routine[:\s]+([^\n.,]+)/i);
    if (delRoutineMatch) {
      return {
        type: 'delete_routine',
        title: delRoutineMatch[1].trim(),
        risk: 'consequential',
        warning: 'This will permanently remove this routine protocol and future occurrences.'
      };
    }

    // 1C. Delete habit (Consequential)
    const delHabitMatch = text.match(/(?:delete|remove)\s+habit[:\s]+"([^"]+)"/i) ||
                          text.match(/Delete habit[:\s]+([^\n.,]+)/i);
    if (delHabitMatch) {
      return {
        type: 'delete_habit',
        title: delHabitMatch[1].trim(),
        risk: 'consequential',
        warning: 'This will permanently delete this habit and reset tracked streak history.'
      };
    }

    // 1D. Delete note (Consequential)
    const delNoteMatch = text.match(/(?:delete|remove)\s+note[:\s]+"([^"]+)"/i) ||
                         text.match(/Delete note[:\s]+([^\n.,]+)/i);
    if (delNoteMatch) {
      return {
        type: 'delete_note',
        title: delNoteMatch[1].trim(),
        text: delNoteMatch[1].trim(),
        risk: 'consequential',
        warning: 'This will remove this note from your scratchpad & debrief logs.'
      };
    }

    // 2. Complete task
    const compTaskMatch = text.match(/(?:mark|complete|finish)\s+task[:\s]+"([^"]+)"/i) ||
                          text.match(/Complete task[:\s]+([^\n.,]+)/i);
    if (compTaskMatch) {
      return {
        type: 'complete_task',
        title: compTaskMatch[1].trim(),
        risk: 'low'
      };
    }

    // 3. Create task proposal
    const taskMatch = text.match(/(?:suggest|recommend|create)\s+task[:\s]+"([^"]+)"/i) ||
                      text.match(/Create task[:\s]+"([^"]+)"/i) ||
                      text.match(/(?:suggest|recommend|create)\s+task[:\s]+([^\n.,]+)/i);
    if (taskMatch) {
      return {
        type: 'create_task',
        title: taskMatch[1].trim(),
        priority: 'Medium',
        category: 'Work',
        risk: 'low'
      };
    }

    // 3B. Create routine proposal
    const routineMatch = text.match(/Create routine[:\s]+"([^"]+)"/i) ||
                         text.match(/(?:suggest|recommend)\s+routine[:\s]+"([^"]+)"/i);
    if (routineMatch) {
      return {
        type: 'create_routine',
        title: routineMatch[1].trim(),
        risk: 'low'
      };
    }

    // 3C. Create habit proposal
    const createHabitMatch = text.match(/Create habit[:\s]+"([^"]+)"/i) ||
                             text.match(/(?:suggest|recommend)\s+habit[:\s]+"([^"]+)"/i);
    if (createHabitMatch) {
      return {
        type: 'create_habit',
        title: createHabitMatch[1].trim(),
        risk: 'low'
      };
    }

    // 3D. Add note proposal (Never convert to task!)
    const noteMatch = text.match(/(?:add|create|save|take|write)\s+note[:\s]+"([^"]+)"/i) ||
                      text.match(/Add note[:\s]+([^\n.,]+)/i) ||
                      text.match(/Note captured[:\s]+"([^"]+)"/i);
    if (noteMatch) {
      return {
        type: 'create_note',
        title: noteMatch[1].trim(),
        text: noteMatch[1].trim(),
        risk: 'low'
      };
    }

    // 4. Start focus session proposal
    const focusMatch = text.match(/Start focus session[:\s]+(\d+)\s*(?:mins|minutes)?/i) ||
                       text.match(/(?:start|begin)\s+(\d+)-minute focus session/i);
    if (focusMatch) {
      return {
        type: 'start_focus',
        duration: parseInt(focusMatch[1], 10) || 25,
        risk: 'low'
      };
    }

    // 5. Log water hydration proposal
    const waterMatch = text.match(/Log water[:\s]+(\d+)\s*(?:glasses|glass)?/i) ||
                       text.match(/Drink\s+(\d+)\s+glasses of water/i);
    if (waterMatch) {
      return {
        type: 'log_water',
        amount: parseInt(waterMatch[1], 10) || 1,
        risk: 'low'
      };
    }

    // 6. Mark habit complete
    const habitMatch = text.match(/Mark habit complete[:\s]+"([^"]+)"/i) ||
                       text.match(/Check off habit[:\s]+"([^"]+)"/i);
    if (habitMatch) {
      return {
        type: 'log_habit',
        title: habitMatch[1].trim(),
        risk: 'low'
      };
    }

    // 7. Log food proposal
    const foodMatch = text.match(/Log food[:\s]+"([^"]+)"/i) ||
                      text.match(/(?:log|record)\s+food[:\s]+"([^"]+)"/i);
    if (foodMatch) {
      return {
        type: 'log_food',
        title: foodMatch[1].trim(),
        name: foodMatch[1].trim(),
        risk: 'low'
      };
    }

    // 7B. Log meal proposal (Multi-item meal)
    const mealMatch = text.match(/Log meal[:\s]+"([^"]+)"/i) ||
                      text.match(/Preview meal[:\s]+"([^"]+)"/i) ||
                      text.match(/(?:log|record)\s+meal[:\s]+"([^"]+)"/i) ||
                      text.match(/Logging\s+([^\n.]+?)\s+to your nutrition tracker/i) ||
                      text.match(/Logging\s+([^\n.]+?)\s+(?:right away|now)/i) ||
                      text.match(/Log meal[:\s]+([^\n.,]+)/i);
    if (mealMatch) {
      return {
        type: 'log_meal',
        title: `Meal: ${mealMatch[1].trim()}`,
        description: mealMatch[1].trim(),
        risk: 'low'
      };
    }

    // 7C. Diary entry proposal
    const diaryMatch = text.match(/(?:write|add|create|save)\s+(?:to\s+)?(?:diary|journal)[:\s]+"([^"]+)"/i) ||
                       text.match(/Create diary entry[:\s]+"([^"]+)"/i) ||
                       text.match(/Diary entry[:\s]+"([^"]+)"/i);
    if (diaryMatch) {
      return {
        type: 'create_diary_entry',
        title: diaryMatch[1].trim(),
        text: diaryMatch[1].trim(),
        risk: 'low'
      };
    }

    // 8. Delete food proposal (Consequential)
    const delFoodMatch = text.match(/(?:delete|remove)\s+food[:\s]+"([^"]+)"/i) ||
                         text.match(/Delete food[:\s]+([^\n.,]+)/i);
    if (delFoodMatch) {
      return {
        type: 'delete_food',
        title: delFoodMatch[1].trim(),
        name: delFoodMatch[1].trim(),
        risk: 'consequential',
        warning: 'This will remove this food entry from today\'s logged nutrition records.'
      };
    }

    // 9. Create calendar event proposal
    const createCalMatch = text.match(/(?:create|schedule|add)\s+calendar\s+event[:\s]+"([^"]+)"/i) ||
                           text.match(/Create calendar event[:\s]+"([^"]+)"/i);
    if (createCalMatch) {
      return {
        type: 'create_calendar_event',
        title: createCalMatch[1].trim(),
        summary: createCalMatch[1].trim(),
        risk: 'low'
      };
    }

    // 10. Delete calendar event proposal (Consequential)
    const delCalMatch = text.match(/(?:delete|remove|cancel)\s+calendar\s+event[:\s]+"([^"]+)"/i) ||
                        text.match(/Delete calendar event[:\s]+([^\n.,]+)/i);
    if (delCalMatch) {
      return {
        type: 'delete_calendar_event',
        title: delCalMatch[1].trim(),
        summary: delCalMatch[1].trim(),
        risk: 'consequential',
        warning: 'This will permanently remove this event from Google Calendar.'
      };
    }

    return null;
  };

  const actionProposal = extractActionProposal(message.content);

  // Extract quick reply options (e.g. [Option Name])
  const quickOptions = React.useMemo(() => {
    if (!message.content || !isAssistant) return [];
    const options = [];
    const bracketMatches = message.content.matchAll(/\[([A-Za-z0-9\s:_-]{2,30})\]/g);
    for (const m of bracketMatches) {
      const opt = m[1].trim();
      if (!['action', 'json', 'x', 'cancel', 'done', 'approved', 'dismiss'].includes(opt.toLowerCase()) && !options.includes(opt)) {
        options.push(opt);
      }
    }
    return options.slice(0, 6);
  }, [message.content, isAssistant]);

  // Markdown renderer for headers, bold, bullets, inline code, and code blocks
  const renderFormattedContent = (text) => {
    if (!text) return null;
    const lines = text.split('\n');

    return lines.map((line, idx) => {
      // Headers
      if (line.startsWith('### ')) {
        return <h4 key={idx} style={{ fontSize: 14, fontWeight: 700, margin: '10px 0 4px', color: 'var(--text-primary)' }}>{line.replace('### ', '')}</h4>;
      }
      if (line.startsWith('## ')) {
        return <h3 key={idx} style={{ fontSize: 15, fontWeight: 800, margin: '14px 0 6px', color: 'var(--text-primary)' }}>{line.replace('## ', '')}</h3>;
      }
      if (line.startsWith('# ')) {
        return <h2 key={idx} style={{ fontSize: 17, fontWeight: 800, margin: '16px 0 8px', color: 'var(--text-primary)' }}>{line.replace('# ', '')}</h2>;
      }
      
      const trimmed = line.trim();
      // Bullet points (handles standard markdown, unicode bullets, and sub-bullets)
      if (trimmed.startsWith('- ') || trimmed.startsWith('* ') || trimmed.startsWith('• ') || trimmed.startsWith('◈ ')) {
        const clean = trimmed.replace(/^[-*•◈]\s*/, '');
        return (
          <div key={idx} style={{ display: 'flex', gap: 8, margin: '4px 0 4px 4px', fontSize: 13.5, lineHeight: 1.6, alignItems: 'flex-start' }}>
            <span style={{ color: 'var(--accent-primary)', fontWeight: 800, fontSize: 14, lineHeight: '20px' }}>•</span>
            <span style={{ flex: 1, color: 'var(--text-primary)' }}>{renderInlineStyles(clean)}</span>
          </div>
        );
      }
      
      // Numbered items e.g. "1. "
      const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
      if (numMatch) {
        return (
          <div key={idx} style={{ display: 'flex', gap: 8, margin: '4px 0 4px 4px', fontSize: 13.5, lineHeight: 1.6, alignItems: 'flex-start' }}>
            <span style={{ color: 'var(--accent-primary)', fontWeight: 700, fontSize: 12, lineHeight: '20px' }}>[{numMatch[1]}]</span>
            <span style={{ flex: 1, color: 'var(--text-primary)' }}>{renderInlineStyles(numMatch[2])}</span>
          </div>
        );
      }

      // Empty lines
      if (!trimmed) {
        return <div key={idx} style={{ height: 6 }} />;
      }
      // Standard line
      return <p key={idx} style={{ margin: '3px 0', fontSize: 13.5, lineHeight: 1.6, color: 'var(--text-primary)' }}>{renderInlineStyles(line)}</p>;
    });
  };

  const renderInlineStyles = (str) => {
    if (!str) return '';
    // Match **bold**, *emphasis/terms*, and `code`
    const parts = str.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={i} style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
        return <strong key={i} style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>{part.slice(1, -1)}</strong>;
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return <code key={i} style={{ padding: '2px 6px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-hover)', border: '1px solid var(--border-subtle)', color: 'var(--accent-primary)', fontSize: 12, fontFamily: 'var(--font-mono)' }}>{part.slice(1, -1)}</code>;
      }
      return part;
    });
  };

  return (
    <div style={{
      display: 'flex',
      gap: 12,
      padding: '14px 16px',
      borderRadius: 'var(--radius-lg)',
      background: isAssistant 
        ? 'var(--bg-surface)' 
        : 'var(--bg-elevated)',
      border: '1px solid var(--border-subtle)',
      borderLeft: isAssistant ? '3px solid var(--accent-primary)' : undefined,
      borderRight: !isAssistant ? '3px solid var(--accent-secondary)' : undefined,
      boxShadow: 'var(--shadow-sm)',
      position: 'relative'
    }}>
      {/* Avatar */}
      <div style={{
        width: 32,
        height: 32,
        borderRadius: 'var(--radius-md)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: isAssistant 
          ? 'rgba(var(--accent-primary-rgb), 0.14)' 
          : 'var(--accent-primary)',
        color: isAssistant ? 'var(--accent-primary)' : '#ffffff',
        boxShadow: isAssistant 
          ? '0 0 10px rgba(var(--accent-primary-rgb), 0.25)' 
          : '0 0 10px rgba(var(--accent-primary-rgb), 0.35)',
        border: isAssistant ? '1px solid rgba(var(--accent-primary-rgb), 0.25)' : 'none',
        flexShrink: 0,
        marginTop: 2
      }}>
        {isAssistant ? (
          <Bot size={17} />
        ) : (
          <User size={16} />
        )}
      </div>

      {/* Content */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: isAssistant ? 'var(--accent-primary)' : 'var(--text-primary)' }}>
              {isAssistant ? 'JARVIS' : 'You'}
            </span>
            <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 500 }}>
              {message.timestamp ? format(new Date(message.timestamp), 'h:mm a') : ''}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <button
              className="btn btn-ghost btn-icon btn-xs"
              onClick={handleCopy}
              title="Copy message text"
              style={{ padding: 4, color: 'var(--text-muted)' }}
            >
              {copied ? <Check size={13} color="var(--color-success)" /> : <Copy size={13} />}
            </button>
            {onDelete && (
              <button
                className="btn btn-ghost btn-icon btn-xs text-danger"
                onClick={() => onDelete(message.id)}
                title="Delete message"
                style={{ padding: 4 }}
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        </div>

        <div style={{ color: 'var(--text-primary)' }}>
          {renderFormattedContent(message.content)}
        </div>

        {/* Quick Selection Options / Questions Chips */}
        {quickOptions.length > 0 && onSelectOption && (
          <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Options:</span>
            {quickOptions.map((opt, i) => (
              <button
                key={i}
                type="button"
                onClick={() => onSelectOption(opt)}
                style={{
                  padding: '4px 12px',
                  borderRadius: 'var(--radius-full)',
                  fontSize: 11.5,
                  fontWeight: 600,
                  background: 'rgba(var(--accent-primary-rgb), 0.1)',
                  border: '1px solid rgba(var(--accent-primary-rgb), 0.25)',
                  color: 'var(--accent-primary)',
                  cursor: 'pointer',
                  transition: 'all var(--transition-fast)'
                }}
              >
                {opt}
              </button>
            ))}
          </div>
        )}

        {/* Direct Autonomous Execution Confirmation / Failure Badge */}
        {message.directExecution && (() => {
          const ok = message.directExecution.executed !== false;
          return (
            <div style={{
              marginTop: 8,
              padding: '8px 12px',
              borderRadius: 8,
              background: ok ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
              border: ok ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(239, 68, 68, 0.35)',
              color: ok ? 'var(--accent-health, #72A99A)' : 'var(--color-danger, #D47C69)',
              fontSize: 12,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: 8
            }}>
              {ok ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
              <span>{message.directExecution.message}</span>
            </div>
          );
        })()}

        {/* Action Proposal Card (Requires Explicit Approval) */}
        {actionProposal && !actionHandled && !message.directExecution && onApproveAction && (
          <div style={{
            marginTop: 12,
            padding: '14px 16px',
            borderRadius: 12,
            background: actionProposal.risk === 'consequential' ? 'rgba(239, 68, 68, 0.08)' : 'rgba(183, 201, 107, 0.08)',
            border: actionProposal.risk === 'consequential' ? '1px solid rgba(239, 68, 68, 0.35)' : '1px solid rgba(183, 201, 107, 0.15)',
            display: 'flex',
            flexDirection: 'column',
            gap: 12
          }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {actionProposal.risk === 'consequential' ? (
                  <AlertTriangle size={18} color="var(--color-danger, var(--status-danger, #D47C69))" />
                ) : (
                  <Sparkles size={16} color="var(--accent-primary)" />
                )}
                <div>
                  <div style={{
                    fontSize: 11,
                    fontWeight: 800,
                    color: actionProposal.risk === 'consequential' ? 'var(--color-danger, var(--status-danger, #D47C69))' : 'var(--text-primary)',
                    textTransform: 'uppercase',
                    letterSpacing: 0.5
                  }}>
                    {actionProposal.risk === 'consequential' ? 'Consequential Action Confirmation' : 'Proposed Action'}
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', marginTop: 2 }}>
                    {actionProposal.type === 'create_note' && `Capture Note: "${actionProposal.text || actionProposal.title}"`}
                    {actionProposal.type === 'delete_note' && `Delete Note: "${actionProposal.text || actionProposal.title}"`}
                    {actionProposal.type === 'create_diary_entry' && `Capture Diary Entry: "${actionProposal.text || actionProposal.title}"`}
                    {actionProposal.type === 'create_task' && `Create Task: "${actionProposal.title}"`}
                    {actionProposal.type === 'complete_task' && `Complete Task: "${actionProposal.title}"`}
                    {actionProposal.type === 'delete_task' && `Delete Task: "${actionProposal.title}"`}
                    {actionProposal.type === 'create_routine' && `Create Routine: "${actionProposal.title}"`}
                    {actionProposal.type === 'delete_routine' && `Delete Routine: "${actionProposal.title}"`}
                    {actionProposal.type === 'create_habit' && `Create Habit: "${actionProposal.title || actionProposal.name}"`}
                    {actionProposal.type === 'delete_habit' && `Delete Habit: "${actionProposal.title || actionProposal.name}"`}
                    {actionProposal.type === 'start_focus' && `Start Focus Session: ${actionProposal.duration} mins`}
                    {actionProposal.type === 'log_water' && `Log Hydration: ${actionProposal.amount} glass${actionProposal.amount > 1 ? 'es' : ''}`}
                    {actionProposal.type === 'log_habit' && `Log Habit: "${actionProposal.title || actionProposal.name}"`}
                    {actionProposal.type === 'log_food' && `Log Food: "${actionProposal.title || actionProposal.name}"`}
                    {actionProposal.type === 'log_meal' && `Log Meal: "${actionProposal.description || actionProposal.title}"`}
                    {actionProposal.type === 'delete_food' && `Delete Food: "${actionProposal.title || actionProposal.name}"`}
                    {!['create_note', 'delete_note', 'create_diary_entry', 'create_task', 'complete_task', 'delete_task', 'create_routine', 'delete_routine', 'create_habit', 'delete_habit', 'start_focus', 'log_water', 'log_habit', 'log_food', 'log_meal', 'delete_food'].includes(actionProposal.type) &&
                      `${actionProposal.type.replace('_', ' ')}: "${actionProposal.title}"`}
                  </div>
                  {actionProposal.warning && (
                    <div style={{ fontSize: 11, color: 'var(--color-danger, var(--status-danger, #D47C69))', marginTop: 2 }}>
                      ⚠️ {actionProposal.warning}
                    </div>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  className={`btn btn-xs ${actionProposal.risk === 'consequential' ? 'btn-danger' : 'btn-primary'}`}
                  onClick={() => {
                    const finalAction = {
                      ...actionProposal,
                      payload: {
                        ...(actionProposal.payload || {}),
                        title: actionProposal.title,
                        text: actionProposal.text,
                        category: selectedCategory,
                        priority: selectedPriority,
                        dueTime: selectedTime,
                        days: selectedFrequency === 'weekdays' ? [1, 2, 3, 4, 5] : selectedFrequency === 'weekends' ? [0, 6] : [0, 1, 2, 3, 4, 5, 6]
                      }
                    };
                    onApproveAction(finalAction);
                    setActionHandled(true);
                  }}
                  style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}
                >
                  <CheckCircle2 size={12} />
                  <span>
                    {actionProposal.risk === 'consequential' ? 'Authorize & Delete' : actionProposal.type === 'create_note' ? 'Save Note' : actionProposal.type === 'create_diary_entry' ? 'Save to Diary' : actionProposal.type === 'log_meal' ? 'Log Meal' : actionProposal.type === 'log_food' ? 'Log Food' : 'Approve & Execute'}
                  </span>
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() => setActionHandled(true)}
                  style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}
                >
                  <X size={12} />
                  <span>Cancel</span>
                </button>
              </div>
            </div>

            {/* Interactive Routine Field Customizer */}
            {actionProposal.type === 'create_routine' && (
              <div style={{ padding: '10px 12px', background: 'var(--bg-elevated)', borderRadius: 10, border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--accent-primary)', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  Configure Routine Preferences (Optional Quick Selection):
                </div>

                {/* Domain Selector */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 700, minWidth: 60 }}>DOMAIN:</span>
                  {['Learning', 'Work', 'Health', 'Fitness', 'General'].map(cat => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      style={{
                        padding: '2px 8px',
                        borderRadius: 6,
                        fontSize: 10,
                        fontWeight: 700,
                        cursor: 'pointer',
                        border: selectedCategory === cat ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                        background: selectedCategory === cat ? 'rgba(183, 201, 107, 0.15)' : 'transparent',
                        color: selectedCategory === cat ? 'var(--accent-primary)' : 'var(--text-secondary)'
                      }}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {/* Priority Selector */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 700, minWidth: 60 }}>PRIORITY:</span>
                  {['High', 'Medium', 'Low'].map(pri => (
                    <button
                      key={pri}
                      type="button"
                      onClick={() => setSelectedPriority(pri)}
                      style={{
                        padding: '2px 8px',
                        borderRadius: 6,
                        fontSize: 10,
                        fontWeight: 700,
                        cursor: 'pointer',
                        border: selectedPriority === pri ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                        background: selectedPriority === pri ? 'rgba(183, 201, 107, 0.15)' : 'transparent',
                        color: selectedPriority === pri ? 'var(--accent-primary)' : 'var(--text-secondary)'
                      }}
                    >
                      {pri}
                    </button>
                  ))}
                </div>

                {/* Frequency Selector */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 700, minWidth: 60 }}>CADENCE:</span>
                  {[
                    { label: 'Every Day', val: 'daily' },
                    { label: 'Weekdays', val: 'weekdays' },
                    { label: 'Weekends', val: 'weekends' }
                  ].map(f => (
                    <button
                      key={f.val}
                      type="button"
                      onClick={() => setSelectedFrequency(f.val)}
                      style={{
                        padding: '2px 8px',
                        borderRadius: 6,
                        fontSize: 10,
                        fontWeight: 700,
                        cursor: 'pointer',
                        border: selectedFrequency === f.val ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                        background: selectedFrequency === f.val ? 'rgba(183, 201, 107, 0.15)' : 'transparent',
                        color: selectedFrequency === f.val ? 'var(--accent-primary)' : 'var(--text-secondary)'
                      }}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {/* Schedule Time Selector */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 700, minWidth: 60 }}>TIME:</span>
                  {['08:00 AM', '12:00 PM', '05:00 PM', '09:00 PM'].map(tm => (
                    <button
                      key={tm}
                      type="button"
                      onClick={() => setSelectedTime(tm)}
                      style={{
                        padding: '2px 8px',
                        borderRadius: 6,
                        fontSize: 10,
                        fontWeight: 700,
                        cursor: 'pointer',
                        border: selectedTime === tm ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                        background: selectedTime === tm ? 'rgba(183, 201, 107, 0.15)' : 'transparent',
                        color: selectedTime === tm ? 'var(--accent-primary)' : 'var(--text-secondary)'
                      }}
                    >
                      {tm}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Interactive Task Field Customizer */}
            {actionProposal.type === 'create_task' && (
              <div style={{ padding: '8px 12px', background: 'var(--bg-elevated)', borderRadius: 10, border: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 700 }}>PRIORITY:</span>
                {['High', 'Medium', 'Low'].map(pri => (
                  <button
                    key={pri}
                    type="button"
                    onClick={() => setSelectedPriority(pri)}
                    style={{
                      padding: '2px 8px',
                      borderRadius: 6,
                      fontSize: 10,
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: selectedPriority === pri ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                      background: selectedPriority === pri ? 'rgba(183, 201, 107, 0.15)' : 'transparent',
                      color: selectedPriority === pri ? 'var(--accent-primary)' : 'var(--text-secondary)'
                    }}
                  >
                    {pri}
                  </button>
                ))}
                <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 700, marginLeft: 8 }}>DOMAIN:</span>
                {['Work', 'Learning', 'Personal', 'Health'].map(cat => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    style={{
                      padding: '2px 8px',
                      borderRadius: 6,
                      fontSize: 10,
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: selectedCategory === cat ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                      background: selectedCategory === cat ? 'rgba(183, 201, 107, 0.15)' : 'transparent',
                      color: selectedCategory === cat ? 'var(--accent-primary)' : 'var(--text-secondary)'
                    }}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
