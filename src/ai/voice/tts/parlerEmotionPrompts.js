/**
 * TASKBAR OS — Indic Parler-TTS 25 Speaking Style & Emotion Mapping
 * Defines precise descriptive prompts that steer the Parler-TTS architecture.
 *
 * Each style maps to a descriptive prompt controlling speaker traits, tone,
 * pacing, pitch intonation, and cinematic JARVIS identity.
 */

export const INDIC_PARLER_EMOTIONS = {
  neutral: {
    id: 'neutral',
    name: 'Neutral',
    description: 'A mature male speaker with a clear, composed and natural voice. He speaks with balanced pacing, clean pronunciation and subtle studio quality.',
    pitch: 'balanced',
    pace: 'moderate',
    indic_accent: 'neutral'
  },
  cinematic: {
    id: 'cinematic',
    name: 'Cinematic',
    description: 'A mature male speaker with a deep, composed and sophisticated voice. He speaks clearly with measured pacing, natural pauses, refined articulation and subtle expressive intonation.',
    pitch: 'deep',
    pace: 'measured',
    indic_accent: 'refined'
  },
  sarcastic: {
    id: 'sarcastic',
    name: 'Sarcastic',
    description: 'A mature male speaker delivering the sentence with dry humour, understated irony and a slightly amused tone. His delivery is controlled, intelligent, natural and playfully sarcastic without exaggeration.',
    pitch: 'balanced',
    pace: 'measured',
    indic_accent: 'wry'
  },
  dry_humour: {
    id: 'dry_humour',
    name: 'Dry Humour',
    description: 'A mature male speaker with a calm, deadpan delivery, subtle wry amusement in his voice, perfectly timed pauses and intelligent witty intonation.',
    pitch: 'deep',
    pace: 'deliberate',
    indic_accent: 'deadpan'
  },
  funny: {
    id: 'funny',
    name: 'Funny',
    description: 'A naturally expressive male speaker using a cheerful conversational tone, subtle humour, lively rhythm and natural variation in pitch.',
    pitch: 'expressive',
    pace: 'lively',
    indic_accent: 'playful'
  },
  playful: {
    id: 'playful',
    name: 'Playful',
    description: 'A warm and witty male speaker with a lighthearted, playful tone, gentle smiling delivery and lively conversational cadence.',
    pitch: 'moderate',
    pace: 'bouncy',
    indic_accent: 'cheerful'
  },
  happy: {
    id: 'happy',
    name: 'Happy',
    description: 'A cheerful, positive male speaker with an uplifting tone, bright articulation and energetic, warm delivery.',
    pitch: 'bright',
    pace: 'moderate_fast',
    indic_accent: 'warm'
  },
  excited: {
    id: 'excited',
    name: 'Excited',
    description: 'An energetic male speaker with expressive intonation, lively rhythm and a naturally enthusiastic delivery.',
    pitch: 'high_dynamic',
    pace: 'fast',
    indic_accent: 'energetic'
  },
  motivational: {
    id: 'motivational',
    name: 'Motivational',
    description: 'A confident and inspiring male speaker with energetic but controlled delivery, clear emphasis on important words and an encouraging tone.',
    pitch: 'resonant',
    pace: 'driving',
    indic_accent: 'commanding'
  },
  inspirational: {
    id: 'inspirational',
    name: 'Inspirational',
    description: 'A resonant, inspiring male speaker with uplifting cadence, purposeful pauses, strong conviction and an empowering tone.',
    pitch: 'deep_resonant',
    pace: 'measured',
    indic_accent: 'visionary'
  },
  emotional: {
    id: 'emotional',
    name: 'Emotional',
    description: 'A warm, expressive and gentle male speaker who communicates sincerity, understanding and emotional depth through natural pacing and subtle changes in vocal intensity.',
    pitch: 'soft_warm',
    pace: 'gentle',
    indic_accent: 'heartfelt'
  },
  empathetic: {
    id: 'empathetic',
    name: 'Empathetic',
    description: 'A calm, caring and reassuring male speaker who speaks gently, naturally and thoughtfully.',
    pitch: 'soft',
    pace: 'unhurried',
    indic_accent: 'caring'
  },
  reassuring: {
    id: 'reassuring',
    name: 'Reassuring',
    description: 'A gentle, grounding male speaker with a steady, soothing voice, warm cadence and dependable, protective presence.',
    pitch: 'warm_low',
    pace: 'steady',
    indic_accent: 'grounded'
  },
  sad: {
    id: 'sad',
    name: 'Sad',
    description: 'A quiet, reflective male speaker with a softer tone, deliberate slow pacing, subdued vocal energy and respectful gentleness.',
    pitch: 'low_soft',
    pace: 'slow',
    indic_accent: 'somber'
  },
  serious: {
    id: 'serious',
    name: 'Serious',
    description: 'A composed male speaker with controlled pitch variation, measured pacing, precise articulation and professional delivery.',
    pitch: 'controlled',
    pace: 'measured',
    indic_accent: 'grave'
  },
  professional: {
    id: 'professional',
    name: 'Professional',
    description: 'An authoritative and articulate male speaker delivering instructions with executive clarity, steady cadence and crisp, polished diction.',
    pitch: 'clear',
    pace: 'steady',
    indic_accent: 'executive'
  },
  confident: {
    id: 'confident',
    name: 'Confident',
    description: 'A self-assured male speaker with a strong, steady voice, unwavering clarity, decisive tempo and composed presence.',
    pitch: 'resonant',
    pace: 'decisive',
    indic_accent: 'assured'
  },
  curious: {
    id: 'curious',
    name: 'Curious',
    description: 'An inquisitive male speaker with an engaged, interested tone, slight upward pitch inflection and keen intellectual interest.',
    pitch: 'varied',
    pace: 'inquisitive',
    indic_accent: 'engaged'
  },
  surprised: {
    id: 'surprised',
    name: 'Surprised',
    description: 'An expressive male speaker with an alert, slightly raised pitch, spontaneous cadence and genuine astonishment.',
    pitch: 'elevated',
    pace: 'spontaneous',
    indic_accent: 'astonished'
  },
  dramatic: {
    id: 'dramatic',
    name: 'Dramatic',
    description: 'A theatrical, resonant male speaker with pronounced dynamic range, intense measured pacing and impactful, cinematic emphasis.',
    pitch: 'theatrical',
    pace: 'deliberate',
    indic_accent: 'epic'
  },
  calm: {
    id: 'calm',
    name: 'Calm',
    description: 'A relaxed male speaker with steady pacing, gentle intonation and smooth delivery.',
    pitch: 'mellow',
    pace: 'relaxed',
    indic_accent: 'serene'
  },
  storytelling: {
    id: 'storytelling',
    name: 'Storytelling',
    description: 'A captivating, narrative male speaker with rich pacing variations, evocative phrasing, immersive pauses and engaging cadence.',
    pitch: 'narrative',
    pace: 'expressive',
    indic_accent: 'storyteller'
  },
  conversational: {
    id: 'conversational',
    name: 'Conversational',
    description: 'An authentic, friendly male speaker talking naturally like a peer, with spontaneous rhythm, relaxed diction and realistic informal delivery.',
    pitch: 'natural',
    pace: 'fluent',
    indic_accent: 'colloquial'
  },
  authoritative: {
    id: 'authoritative',
    name: 'Authoritative',
    description: 'A commanding male speaker with deep vocal weight, firm deliberate tempo, crisp discipline and unwavering command.',
    pitch: 'deep_firm',
    pace: 'measured_firm',
    indic_accent: 'command'
  },
  thoughtful: {
    id: 'thoughtful',
    name: 'Thoughtful',
    description: 'A contemplative male speaker speaking with reflective pauses, gentle analytical tone, measured pace and philosophical depth.',
    pitch: 'introspective',
    pace: 'slow_measured',
    indic_accent: 'philosophical'
  }
};

/**
 * Returns the effective Parler-TTS description for a given emotion and language.
 */
export function buildParlerDescription(emotionKey = 'cinematic', language = 'en', options = {}) {
  const base = INDIC_PARLER_EMOTIONS[emotionKey] || INDIC_PARLER_EMOTIONS.cinematic;
  let desc = base.description;

  // Language-specific phonetic nuance additions
  if (language === 'hi') {
    desc += ' He speaks fluent and refined Hindi with natural native cadence.';
  } else if (language === 'te') {
    desc += ' He speaks fluent and refined Telugu with clear pronunciation and natural native cadence.';
  } else if (language === 'ta') {
    desc += ' He speaks fluent and refined Tamil with natural native cadence.';
  } else if (language === 'kn') {
    desc += ' He speaks fluent and refined Kannada with natural native cadence.';
  } else if (language === 'mr') {
    desc += ' He speaks fluent and refined Marathi with natural native cadence.';
  } else if (language === 'bn') {
    desc += ' He speaks fluent and refined Bengali with natural native cadence.';
  }

  // Sarcasm intensity customization if provided
  if (options.sarcasmIntensity && (emotionKey === 'sarcastic' || emotionKey === 'dry_humour')) {
    if (options.sarcasmIntensity > 0.8) {
      desc += ' Delivering with noticeable dry British-style irony and sharp wit.';
    }
  }

  return desc;
}

export const getParlerEmotionPrompt = buildParlerDescription;
export default INDIC_PARLER_EMOTIONS;

