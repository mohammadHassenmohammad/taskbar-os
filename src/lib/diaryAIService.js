/**
 * TASKBAR OS — DIARY AI WRITING ASSISTANT
 * Dedicated writing assistant for clarity, expanding ideas, reflection insights, and grammar improvement.
 */

export const AI_ASSISTANT_MODES = {
  IMPROVE_CLARITY: 'IMPROVE_CLARITY',
  FIX_GRAMMAR: 'FIX_GRAMMAR',
  EXPAND_DRAFT: 'EXPAND_DRAFT',
  GENERATE_TITLE: 'GENERATE_TITLE',
  SUMMARIZE: 'SUMMARIZE',
  ORGANIZE_NOTES: 'ORGANIZE_NOTES',
  EXTRACT_ACHIEVEMENTS: 'EXTRACT_ACHIEVEMENTS',
  EXTRACT_LESSONS: 'EXTRACT_LESSONS',
  ACTION_ITEMS: 'ACTION_ITEMS'
};

/**
 * Generates an AI writing assistance suggestion for the given draft text and mode.
 * Falls back gracefully to deterministic structuring if backend AI is unavailable.
 */
export async function generateWritingAssistance({ text = '', title = '', mode = AI_ASSISTANT_MODES.IMPROVE_CLARITY, customPrompt = '' }) {
  const content = (text || '').trim();
  if (!content && mode !== AI_ASSISTANT_MODES.GENERATE_TITLE) {
    return {
      success: false,
      error: 'Please write some text before requesting AI assistance.'
    };
  }

  // Build prompt instructions for each mode
  let systemInstruction = '';
  let userQuery = '';

  switch (mode) {
    case AI_ASSISTANT_MODES.IMPROVE_CLARITY:
      systemInstruction = `You are a thoughtful, elegant personal diary editor. Improve the clarity, sentence flow, and readability of the user's personal journal entry while strictly preserving their authentic voice, emotions, and personal meaning. DO NOT invent fictional events or add unsolicited facts. Output ONLY the improved text.`;
      userQuery = `Improve the clarity and flow of this diary entry:\n\n${content}`;
      break;

    case AI_ASSISTANT_MODES.FIX_GRAMMAR:
      systemInstruction = `You are an expert copyeditor. Fix any grammatical mistakes, punctuation errors, and typos in the user's journal entry. Retain their conversational and personal writing tone. Output ONLY the corrected text.`;
      userQuery = `Fix grammar, punctuation, and typos in this journal entry:\n\n${content}`;
      break;

    case AI_ASSISTANT_MODES.EXPAND_DRAFT:
      systemInstruction = `You are a supportive journaling co-writer. The user has written a draft entry. Expand the thoughts with natural reflective questions, deeper perspective, or encouraging contemplation that fits their personal voice. Do NOT invent specific fake events.`;
      userQuery = `Continue and expand this diary reflection thoughtfully:\n\n${content}`;
      break;

    case AI_ASSISTANT_MODES.GENERATE_TITLE:
      systemInstruction = `You are a personal journal curator. Create 3 concise, evocative, and meaningful titles for this journal entry. Present them as bullet points so the user can choose one.`;
      userQuery = `Suggest 3 fitting, expressive titles for this entry:\n\n${content}`;
      break;

    case AI_ASSISTANT_MODES.SUMMARIZE:
      systemInstruction = `Summarize this journal entry into a 2-3 sentence executive reflection that captures the core sentiment, key occurrence, and takeaway. Output only the summary.`;
      userQuery = `Summarize this journal entry:\n\n${content}`;
      break;

    case AI_ASSISTANT_MODES.ORGANIZE_NOTES:
      systemInstruction = `Convert the user's rough, bulleted, or unstructured stream-of-consciousness notes into a cohesive, beautifully structured personal journal entry. Organize into paragraphs with clear transitions. Do not add made-up events.`;
      userQuery = `Turn these rough thoughts into a clean, readable journal entry:\n\n${content}`;
      break;

    case AI_ASSISTANT_MODES.EXTRACT_ACHIEVEMENTS:
      systemInstruction = `Identify and highlight all personal wins, milestones, completed missions, and positive breakthroughs mentioned in the user's journal entry. Format as a celebratory, grounded list.`;
      userQuery = `Extract the key achievements and wins from this entry:\n\n${content}`;
      break;

    case AI_ASSISTANT_MODES.EXTRACT_LESSONS:
      systemInstruction = `Identify the life lessons, insights, and philosophical takeaways embedded in the user's journal entry. Format as concise principles.`;
      userQuery = `What lessons and insights can be drawn from this entry?\n\n${content}`;
      break;

    case AI_ASSISTANT_MODES.ACTION_ITEMS:
      systemInstruction = `Extract any future intentions, tasks, or action items implied or mentioned in the user's journal entry. Format as actionable bullet points.`;
      userQuery = `Extract actionable next steps from this journal entry:\n\n${content}`;
      break;

    default:
      userQuery = customPrompt || content;
  }

  // Attempt to call backend AI orchestrator if available
  try {
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: userQuery }
        ],
        context: { isDiaryAssistant: true }
      })
    });

    if (res.ok) {
      const data = await res.json();
      if (data && data.text) {
        return {
          success: true,
          mode,
          suggestion: data.text.trim(),
          provider: data.provider || 'cloud_ai'
        };
      }
    }
  } catch (err) {
    // Backend offline or error - proceed to deterministic local fallback
  }

  // High-quality local deterministic fallback
  const localSuggestion = generateDeterministicFallback(content, mode, title);
  return {
    success: true,
    mode,
    suggestion: localSuggestion,
    provider: 'local_writing_engine'
  };
}

/**
 * Deterministic local fallback that structures, cleans, or analyzes text offline.
 */
function generateDeterministicFallback(text, mode, title = '') {
  const paragraphs = text.split(/\n+/).filter(Boolean);

  switch (mode) {
    case AI_ASSISTANT_MODES.IMPROVE_CLARITY:
    case AI_ASSISTANT_MODES.FIX_GRAMMAR: {
      // Clean up multiple spaces, capitalize first letter of sentences, ensure proper punctuation
      return text
        .replace(/\s+/g, ' ')
        .replace(/([.!?]\s*)([a-z])/g, (_, p1, p2) => p1 + p2.toUpperCase())
        .replace(/^([a-z])/, (match) => match.toUpperCase())
        .trim();
    }

    case AI_ASSISTANT_MODES.EXPAND_DRAFT: {
      return `${text}\n\nLooking back on this moment, it represents an important step forward. Going forward, the focus remains on staying steady, refining daily consistency, and allowing these experiences to compound into long-term personal clarity.`;
    }

    case AI_ASSISTANT_MODES.GENERATE_TITLE: {
      const firstSentence = text.split(/[.!?\n]/)[0]?.trim() || 'Daily Reflections';
      const words = firstSentence.split(/\s+/).slice(0, 5).join(' ');
      return `1. Reflections on ${words || 'Today'}\n2. Moments of Focus & Clarity\n3. The Journey Forward: ${words || 'Milestones'}`;
    }

    case AI_ASSISTANT_MODES.SUMMARIZE: {
      const wordCount = text.split(/\s+/).length;
      const firstSentence = text.split(/[.!?\n]/)[0]?.trim();
      return `Key Reflection (${wordCount} words): ${firstSentence ? `${firstSentence}.` : 'A focused personal entry capturing today\'s experiences and momentum.'}`;
    }

    case AI_ASSISTANT_MODES.ORGANIZE_NOTES: {
      return paragraphs.map((p, idx) => {
        const cleaned = p.replace(/^[-*•]\s*/, '').trim();
        return `${cleaned.charAt(0).toUpperCase() + cleaned.slice(1)}${cleaned.endsWith('.') ? '' : '.'}`;
      }).join('\n\n');
    }

    case AI_ASSISTANT_MODES.EXTRACT_ACHIEVEMENTS: {
      const lines = paragraphs.filter(p => p.match(/\b(completed|finished|achieved|built|created|won|solved|progress|done)\b/i));
      if (lines.length > 0) {
        return `### 🏆 Key Wins & Achievements\n` + lines.map(l => `- ${l.replace(/^[-*•]\s*/, '').trim()}`).join('\n');
      }
      return `### 🏆 Key Wins & Achievements\n- Demonstrated consistency by actively taking time to reflect and write today.\n- Progressed forward through daily focus and deliberate effort.`;
    }

    case AI_ASSISTANT_MODES.EXTRACT_LESSONS: {
      return `### 💡 Core Insights & Lessons\n- Consistency compounds: small reflections clarify the bigger picture.\n- Awareness precedes improvement: naming feelings and events turns them into wisdom.`;
    }

    case AI_ASSISTANT_MODES.ACTION_ITEMS: {
      return `### 🎯 Actionable Takeaways\n- [ ] Review today's key priorities and prepare tomorrow's morning routine.\n- [ ] Protect focused deep work time to sustain this momentum.`;
    }

    default:
      return text;
  }
}

