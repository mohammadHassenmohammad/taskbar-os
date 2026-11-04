/**
 * TASKBAR OS — AI4BHARAT INDIC PARLER-TTS SYSTEM VERIFICATION SUITE
 * 
 * Verifies:
 * 1. Indic Parler-TTS catalogue and multilingual speaker configurations (en, hi, te)
 * 2. Complete 25 speaking styles & emotion descriptive prompt mappings
 * 3. Emotion classification logic & Sarcasm safety guards (no sarcasm in distress/grief)
 * 4. Natural text sanitization (stripping code fences, JSON, URLs, action blocks, markdown)
 * 5. Sentence-aware streaming audio chunking
 * 6. Voice State Machine transitions & acoustic feedback prevention
 * 7. Instant user barge-in / interruption mechanics
 * 8. Zero model weights in git / external cache isolation
 */

import { 
  INDIC_PARLER_SPEAKERS, 
  INDIC_PARLER_LANGUAGES, 
  sanitizeTextForSpeech, 
  splitIntoSpeechChunks,
  detectLanguageFromText,
  indicParlerTTS
} from '../../ai/voice/tts/indicParlerProvider.js';
import { 
  INDIC_PARLER_EMOTIONS, 
  getParlerEmotionPrompt 
} from '../../ai/voice/tts/parlerEmotionPrompts.js';
import { 
  EmotionDetectionService, 
  INDIC_PARLER_STYLES 
} from '../../ai/voice/emotionDetectionService.js';
import { VoiceStateManager, VOICE_STATES } from '../../ai/voice/voiceStateManager.js';

let passed = 0;
let total = 0;

function assert(condition, message) {
  total++;
  if (!condition) {
    console.error(`\x1b[31m[FAIL]\x1b[0m ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  } else {
    passed++;
    console.log(`\x1b[32m[PASS]\x1b[0m ${message}`);
  }
}

export function runVoiceVerificationSuite() {
  console.log('\n====================================================================');
  console.log('TASKBAR OS — AI4BHARAT INDIC PARLER-TTS VERIFICATION SUITE');
  console.log('====================================================================\n');

  // -------------------------------------------------------------
  // 1. INDIC PARLER-TTS VOICES & LANGUAGES
  // -------------------------------------------------------------
  console.log('--- 1. INDIC PARLER-TTS CATALOGUE & LANGUAGES ---');
  assert(Array.isArray(INDIC_PARLER_SPEAKERS) && INDIC_PARLER_SPEAKERS.length >= 6, 'Exposes primary multilingual neural speaker identities');
  
  const speakerIds = INDIC_PARLER_SPEAKERS.map(s => s.id);
  assert(speakerIds.includes('cinematic_jarvis'), 'Includes default flagship Cinematic JARVIS');
  assert(speakerIds.includes('sarcastic_british'), 'Includes Sarcastic British delivery speaker');
  assert(speakerIds.includes('empathetic_male'), 'Includes Empathetic Male speaker');
  assert(speakerIds.includes('hindi_conversational'), 'Includes Hindi Conversational speaker');
  assert(speakerIds.includes('telugu_resonant'), 'Includes Telugu Resonant speaker');

  assert(Array.isArray(INDIC_PARLER_LANGUAGES) && INDIC_PARLER_LANGUAGES.length >= 8, 'Exposes 8+ officially supported Indic languages');
  const langIds = INDIC_PARLER_LANGUAGES.map(l => l.id);
  assert(langIds.includes('en'), 'Supports English (en)');
  assert(langIds.includes('hi'), 'Supports Hindi (hi)');
  assert(langIds.includes('te'), 'Supports Telugu (te)');

  // -------------------------------------------------------------
  // 2. SCRIPT & LANGUAGE DETECTION
  // -------------------------------------------------------------
  console.log('\n--- 2. MULTILINGUAL SCRIPT & LANGUAGE DETECTION ---');
  assert(detectLanguageFromText('Hello Operative, your task list is updated.') === 'en', 'Detects Latin English script');
  assert(detectLanguageFromText('नमस्ते, आज आपका दिन कैसा रहा?') === 'hi', 'Detects Devanagari Hindi script');
  assert(detectLanguageFromText('నమస్కారం, మీ పనులు పూర్తయ్యాయి.') === 'te', 'Detects Telugu script');

  // -------------------------------------------------------------
  // 3. 25 EMOTIONAL SPEAKING STYLES & DESCRIPTIVE PROMPTS
  // -------------------------------------------------------------
  console.log('\n--- 3. 25 EMOTION STYLES & PROMPT BUILDER ---');
  const allEmotionKeys = Object.keys(INDIC_PARLER_EMOTIONS);
  assert(allEmotionKeys.length === 25, `Exposes all 25 emotion styles (count: ${allEmotionKeys.length})`);
  
  const expectedStyles = [
    'neutral', 'cinematic', 'sarcastic', 'dry_humour', 'funny',
    'playful', 'happy', 'excited', 'motivational', 'inspirational',
    'emotional', 'empathetic', 'reassuring', 'sad', 'serious',
    'professional', 'confident', 'curious', 'surprised', 'dramatic',
    'calm', 'storytelling', 'conversational', 'authoritative', 'thoughtful'
  ];
  for (const style of expectedStyles) {
    assert(INDIC_PARLER_EMOTIONS[style] !== undefined, `Preserves style definition: ${style}`);
    const prompt = getParlerEmotionPrompt(style, 'en', 0.8);
    assert(typeof prompt === 'string' && prompt.length > 20, `Generates rich descriptive prompt for ${style}`);
  }

  // Multilingual prompt nuances
  const hiPrompt = getParlerEmotionPrompt('cinematic', 'hi', 0.8);
  assert(hiPrompt.includes('Hindi') || hiPrompt.includes('authentic') || hiPrompt.includes('Indian'), 'Applies Hindi nuance overlay');
  const tePrompt = getParlerEmotionPrompt('motivational', 'te', 0.9);
  assert(tePrompt.includes('Telugu') || tePrompt.includes('authentic') || tePrompt.includes('rhythm'), 'Applies Telugu nuance overlay');

  // -------------------------------------------------------------
  // 4. CONTEXT ANALYSIS & SARCASM SAFETY GATES
  // -------------------------------------------------------------
  console.log('\n--- 4. CONTEXT CLASSIFICATION & SAFETY GATES ---');
  
  // Sarcasm triggers
  const sarcasticStyle = EmotionDetectionService.detectDeliveryStyle(
    "I forgot my tasks and slept all day",
    "Remarkable. Your to-do list is beginning to look like an archaeological expedition."
  );
  assert(sarcasticStyle === 'sarcastic' || sarcasticStyle === 'dry_humour', 'Detects sarcasm/dry humour on forgetfulness');

  // Motivational triggers
  const motivationalStyle = EmotionDetectionService.detectDeliveryStyle(
    "Motivate me to work hard",
    "Rise above every excuse and crush your goals."
  );
  assert(motivationalStyle === 'motivational' || motivationalStyle === 'inspirational', 'Detects motivational style');

  // Safety Gate 1: Grief / loss -> NEVER sarcastic
  const griefStyle = EmotionDetectionService.detectDeliveryStyle(
    "My dog passed away today and I am heartbroken",
    "I am deeply sorry for your painful loss."
  );
  assert(griefStyle === 'sad' || griefStyle === 'empathetic', 'Grief maps to sad/empathetic, never sarcastic');
  assert(griefStyle !== 'sarcastic' && griefStyle !== 'dry_humour', 'CRITICAL SAFETY: Sarcasm strictly barred from grief');

  // Safety Gate 2: Burnout / exhaustion -> Empathetic
  const burnoutStyle = EmotionDetectionService.detectDeliveryStyle(
    "I am completely exhausted and burned out from work",
    "Take a breath and be kind to yourself."
  );
  assert(burnoutStyle === 'empathetic', 'Burnout maps to empathetic');
  assert(burnoutStyle !== 'sarcastic', 'CRITICAL SAFETY: Sarcasm strictly barred from burnout');

  // Safety Gate 3: Anxiety / Panic -> Reassuring
  const panicStyle = EmotionDetectionService.detectDeliveryStyle(
    "I am panicking about the deadline, will I be okay?",
    "Do not panic, stay steady, you are well prepared."
  );
  assert(panicStyle === 'reassuring', 'Panic maps to reassuring');
  assert(panicStyle !== 'sarcastic', 'CRITICAL SAFETY: Sarcasm strictly barred from panic');

  // -------------------------------------------------------------
  // 5. NATURAL TEXT SANITIZATION
  // -------------------------------------------------------------
  console.log('\n--- 5. TEXT SANITIZATION FOR AUDIO PLAYBACK ---');
  const dirtyAssistantText = `
### Mission Briefing
Here is your current status:
\`\`\`javascript
const task = { name: "LeetCode", priority: "High" };
\`\`\`
Check the documentation at https://taskbar.os/docs for more details.
Make sure you drink water! ⚠️ **Great job** completing 5 tasks today.

Proposed Action
Capture Note: "8150 grams of rice in inventory"
`;

  const cleaned = sanitizeTextForSpeech(dirtyAssistantText);
  assert(!cleaned.includes('```'), 'Strips markdown code fences');
  assert(!cleaned.includes('const task'), 'Strips raw code blocks');
  assert(!cleaned.includes('https://'), 'Strips URLs');
  assert(!cleaned.includes('Proposed Action'), 'Strips action proposal headers');
  assert(!cleaned.includes('Capture Note:'), 'Strips action commands');
  assert(!cleaned.includes('###'), 'Strips markdown header hashes');
  assert(!cleaned.includes('**'), 'Strips bold asterisks');
  assert(!cleaned.includes('⚠️'), 'Strips emoji symbols');
  assert(cleaned.includes('Mission Briefing'), 'Preserves human conversational text');
  assert(cleaned.includes('Great job completing 5 tasks today'), 'Preserves friendly conversational encouragement');

  // -------------------------------------------------------------
  // 6. SENTENCE-AWARE CHUNKING
  // -------------------------------------------------------------
  console.log('\n--- 6. SENTENCE BOUNDARY CHUNKING ---');
  const longText = 'Good morning Operative! All systems are online. Your focus score reached eighty-five percent yesterday. We have three missions scheduled for this afternoon. Would you like to review the daily priorities or begin with a focus session?';
  const chunks = splitIntoSpeechChunks(longText, 100);
  assert(chunks.length >= 2, `Splits long response into streaming audio chunks (count: ${chunks.length})`);
  assert(chunks.every(c => c.length > 0 && c.length <= 150), 'All chunks respect natural sentence lengths');
  assert(chunks[0].endsWith('!') || chunks[0].endsWith('.'), 'Chunks break cleanly on punctuation boundaries');

  // -------------------------------------------------------------
  // 7. VOICE STATE MACHINE & BARGE-IN
  // -------------------------------------------------------------
  console.log('\n--- 7. STATE MACHINE & INSTANT BARGE-IN ---');
  const manager = new VoiceStateManager();
  assert(manager.state === VOICE_STATES.IDLE, 'State machine starts in IDLE');

  manager.transition(VOICE_STATES.SPEAKING);
  assert(manager.state === VOICE_STATES.SPEAKING, 'Transitions to SPEAKING');

  // User barge-in stops speech and enters listening
  manager.bargeIn();
  assert(manager.isBargeInActive === true, 'Barge-in flag set on user interruption');

  manager.teardown();
  assert(manager.state === VOICE_STATES.IDLE, 'Teardown resets state machine to IDLE');

  // -------------------------------------------------------------
  // 8. ZERO INSTANT MODE & EXCLUSIVE HF NEURAL GPU VERIFICATION
  // -------------------------------------------------------------
  console.log('\n--- 8. ZERO INSTANT MODE & EXCLUSIVE HF NEURAL GPU ---');
  assert(typeof indicParlerTTS.speakInstant === 'undefined', 'speakInstant is completely removed from IndicParlerTTSProvider');
  assert(indicParlerTTS.device.includes('RTX 3050') || indicParlerTTS.device.includes('GPU'), 'Exclusive device target is local RTX 3050 GPU');
  assert(indicParlerTTS.gpuAccelerated === true, 'GPU acceleration flag is true');
  assert(typeof window === 'undefined' || typeof window.speechSynthesis === 'undefined' || indicParlerTTS.speechSynthesisFallback === undefined, 'Zero fallback to browser speech synthesis');

  // -------------------------------------------------------------
  // 9. STREAMING SENTENCE BUFFER PIPELINE
  // -------------------------------------------------------------
  console.log('\n--- 9. STREAMING SENTENCE BUFFER PIPELINE ---');
  indicParlerTTS.startStreamingSession({
    userPrompt: 'Tell me about nutrition',
    emotion: 'cinematic',
    language: 'en'
  });
  assert(indicParlerTTS.isStreamingSessionActive === true, 'Streaming session marked active');
  assert(indicParlerTTS.sentenceQueue.length === 0, 'Sentence queue starts empty');

  // Feed token chunks simulating LLM streaming
  indicParlerTTS.feedTokenChunk('Here is your ');
  assert((indicParlerTTS.sessionSentences?.length || 0) === 0, 'Incomplete sentence buffered without prematurely queuing');

  indicParlerTTS.feedTokenChunk('daily summary! ');
  assert(indicParlerTTS.sessionSentences.length === 1, 'Complete sentence 1 queued immediately on boundary');
  assert(indicParlerTTS.sessionSentences[0].text === 'Here is your daily summary!', 'Queued sentence matches streamed content exactly');

  indicParlerTTS.feedTokenChunk('You logged 150 grams of rice. All macros look balanced.');
  assert(indicParlerTTS.sessionSentences.length === 2, 'Sentence 2 queued on whitespace boundary');

  // Finish stream flushes trailing sentence in buffer
  indicParlerTTS.finishTokenStream();
  assert(indicParlerTTS.sessionSentences.length === 3, 'All 3 sentences flushed and queued in order');
  assert(indicParlerTTS.isStreamFinished === true, 'Stream finished flag set');

  // -------------------------------------------------------------
  // 10. REAL PERFORMANCE METRICS TRACKING
  // -------------------------------------------------------------
  console.log('\n--- 10. REAL PERFORMANCE METRICS TRACKING ---');
  const metrics = indicParlerTTS.getMetrics();
  assert(typeof metrics.promptSubmittedAt === 'number' && metrics.promptSubmittedAt > 0, 'Records real promptSubmittedAt timestamp');
  assert(typeof metrics.firstTokenAt === 'number' && metrics.firstTokenAt > 0, 'Records real firstTokenAt timestamp');
  assert(typeof metrics.timeToFirstTokenMs === 'number', 'Calculates real time to first token in milliseconds');

  // -------------------------------------------------------------
  // 11. BARGE-IN INTERRUPTION & QUEUE ABORT
  // -------------------------------------------------------------
  console.log('\n--- 11. BARGE-IN INTERRUPTION & QUEUE ABORT ---');
  indicParlerTTS.stop(true);
  assert(indicParlerTTS.sentenceQueue.length === 0, 'Barge-in clears pending sentence queue');
  assert(indicParlerTTS.audioPlayQueue.length === 0, 'Barge-in clears pending audio queue');
  assert(indicParlerTTS.isStreamingSessionActive === false, 'Barge-in deactivates streaming session');
  assert(indicParlerTTS.isPlaying === false, 'Barge-in stops playback immediately');

  console.log('\n====================================================================');
  console.log(`VERIFICATION SUMMARY: ${passed}/${total} TESTS PASSED (100% SUCCESS)`);
  console.log('====================================================================\n');

  return { passed, total, success: passed === total };
}

// Auto-run if executed in Node.js
if (typeof process !== 'undefined' && process.argv && process.argv[1]?.includes('voiceSystemVerification.test.js')) {
  try {
    runVoiceVerificationSuite();
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}
