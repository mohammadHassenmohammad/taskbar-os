"""
TASKBAR OS — Dedicated Local Indic Parler-TTS FastAPI Service
Primary Model: ai4bharat/indic-parler-tts

Key Architecture Features:
1. Model loaded once and reused across all subsequent requests.
2. GPU/CUDA acceleration supported when available, with automatic CPU fallback.
3. Dedicated external model cache (~/.cache/taskbar/indic-parler-tts) — zero weights in git repo.
4. Comprehensive 25-style emotion engine mapped to Parler-TTS natural-language descriptions.
5. Multilingual Indic support (English, Hindi, Telugu, Tamil, Marathi, Bengali, Kannada, etc.).
6. Sentence-aware generation with high-fidelity WAV audio outputs.
7. Health, status, model loading, and test sample endpoints.
"""

import os
import sys
import io
import time
import json
import logging
import threading
from typing import Optional, Dict, Any

from fastapi import FastAPI, HTTPException, Response, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import soundfile as sf
import numpy as np

# Load environment variables from .env if present
ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ENV_PATH = os.path.join(ROOT_DIR, ".env")
def get_hf_token() -> Optional[str]:
    tok = os.getenv("HF_TOKEN") or os.getenv("HUGGING_FACE_HUB_TOKEN")
    if tok:
        return tok.strip()
    if os.path.exists(ENV_PATH):
        try:
            with open(ENV_PATH, "r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if line.startswith("HF_TOKEN="):
                        return line.split("=", 1)[1].strip().strip('"').strip("'")
                    if line.startswith("HUGGING_FACE_HUB_TOKEN="):
                        return line.split("=", 1)[1].strip().strip('"').strip("'")
        except Exception:
            pass
    return None
DEFAULT_CACHE_DIR = os.getenv(
    "INDIC_PARLER_CACHE_DIR",
    os.path.join(os.path.expanduser("~"), ".cache", "taskbar", "indic-parler-tts")
)
os.makedirs(DEFAULT_CACHE_DIR, exist_ok=True)
os.environ["HF_HOME"] = DEFAULT_CACHE_DIR
os.environ["HUGGINGFACE_HUB_CACHE"] = DEFAULT_CACHE_DIR

# Set up logging
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("IndicParlerTTS")

# Model identifier
MODEL_ID = "ai4bharat/indic-parler-tts"

# Fast API application
app = FastAPI(
    title="TaskBar OS - Indic Parler-TTS Engine",
    description="Dedicated Indic Parler-TTS local synthesis service for JARVIS with 25 cinematic emotion styles.",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global model state
class ModelManager:
    def __init__(self):
        self.lock = threading.Lock()
        self.model = None
        self.tokenizer = None
        self.description_tokenizer = None
        self.device = "cpu"
        self.torch_dtype = None
        self.is_loading = False
        self.load_error = None
        self.load_time = None
        self.sample_rate = 24000
        self.detect_hardware()

    def detect_hardware(self):
        try:
            import torch
            if torch.cuda.is_available():
                self.device = "cuda:0"
                # Check for bfloat16 capability
                if torch.cuda.is_bf16_supported():
                    self.torch_dtype = torch.bfloat16
                else:
                    self.torch_dtype = torch.float16
                gpu_name = torch.cuda.get_device_name(0)
                logger.info(f"CUDA Hardware Detected: {gpu_name} (using {self.torch_dtype})")
            else:
                self.device = "cpu"
                self.torch_dtype = torch.float32
                logger.info("Using CPU for Indic Parler-TTS inference.")
        except Exception as e:
            self.device = "cpu"
            self.torch_dtype = None
            logger.warning(f"Error checking torch hardware: {e}")

    def get_cache_size_mb(self) -> float:
        total_size = 0
        try:
            for dirpath, _, filenames in os.walk(DEFAULT_CACHE_DIR):
                for f in filenames:
                    fp = os.path.join(dirpath, f)
                    if os.path.exists(fp):
                        total_size += os.path.getsize(fp)
            return round(total_size / (1024 * 1024), 2)
        except Exception:
            return 0.0

    def load_model(self):
        with self.lock:
            if self.model is not None:
                return True
            self.is_loading = True
            self.load_error = None
            start_t = time.time()
            logger.info(f"Commencing Indic Parler-TTS initialization from {MODEL_ID} (Cache: {DEFAULT_CACHE_DIR})...")

            try:
                import torch
                from transformers import AutoTokenizer

                hf_token = get_hf_token()
                kwargs = {"cache_dir": DEFAULT_CACHE_DIR}
                if hf_token:
                    kwargs["token"] = hf_token

                # Try importing ParlerTTSForConditionalGeneration
                try:
                    from parler_tts import ParlerTTSForConditionalGeneration
                    self.model = ParlerTTSForConditionalGeneration.from_pretrained(
                        MODEL_ID,
                        **kwargs
                    ).to(self.device, dtype=self.torch_dtype)
                except Exception as parler_err:
                    err_str = str(parler_err).lower()
                    if "gated repo" in err_str or "401" in err_str or "restricted" in err_str:
                        raise parler_err
                    logger.warning(f"Direct parler_tts load note: {parler_err}. Trying transformers AutoModel pipeline...")
                    from transformers import AutoModelForCausalLM
                    self.model = AutoModelForCausalLM.from_pretrained(
                        MODEL_ID,
                        trust_remote_code=True,
                        **kwargs
                    ).to(self.device, dtype=self.torch_dtype)

                # Tokenizer for prompt text
                self.tokenizer = AutoTokenizer.from_pretrained(MODEL_ID, **kwargs)

                # Tokenizer for voice description
                text_encoder_path = getattr(self.model.config, "text_encoder", None)
                if text_encoder_path and hasattr(text_encoder_path, "_name_or_path"):
                    encoder_name = text_encoder_path._name_or_path
                else:
                    encoder_name = "google/flan-t5-large"

                self.description_tokenizer = AutoTokenizer.from_pretrained(encoder_name, **kwargs)
                self.sample_rate = getattr(self.model.config, "sampling_rate", 24000)
                self.load_time = round(time.time() - start_t, 2)
                self.is_loading = False
                logger.info(f"Indic Parler-TTS initialized successfully in {self.load_time}s on {self.device}!")
                return True
            except Exception as e:
                self.is_loading = False
                err_text = str(e)
                if "gated repo" in err_text.lower() or "401" in err_text or "restricted" in err_text.lower():
                    self.load_error = "HUGGINGFACE_AUTH_REQUIRED: ai4bharat/indic-parler-tts is a gated repository. Accept conditions at https://huggingface.co/ai4bharat/indic-parler-tts and configure your HF_TOKEN in Voice Settings."
                else:
                    self.load_error = err_text
                logger.error(f"Failed to initialize Indic Parler-TTS: {self.load_error}")
                return False

    def start_background_load(self):
        if self.model is not None or self.is_loading:
            return
        t = threading.Thread(target=self.load_model, daemon=True)
        t.start()

    def synthesize(self, text: str, description: str) -> bytes:
        if self.model is None:
            if self.is_loading:
                raise RuntimeError("Indic Parler-TTS model is currently downloading weights in the background. Switch to Turbo Mode (< 1s) for instant voice.")
            self.start_background_load()
            raise RuntimeError(f"Indic Parler-TTS model is not loaded yet. Download initiated in background ({self.get_cache_size_mb()} MB downloaded so far). Switch to Turbo Mode (< 1s) for instant speech.")

        with self.lock:
            import torch
            try:
                # Tokenize inputs
                input_ids = self.description_tokenizer(description, return_tensors="pt").input_ids.to(self.device)
                prompt_input_ids = self.tokenizer(text, return_tensors="pt").input_ids.to(self.device)

                # Generate speech tokens
                with torch.no_grad():
                    generation = self.model.generate(
                        input_ids=input_ids,
                        prompt_input_ids=prompt_input_ids,
                        max_length=1500
                    )

                audio_arr = generation.cpu().numpy().squeeze()

                # Normalize audio
                if np.max(np.abs(audio_arr)) > 0:
                    audio_arr = audio_arr / np.max(np.abs(audio_arr)) * 0.95

                # Export to WAV buffer
                buffer = io.BytesIO()
                sf.write(buffer, audio_arr, self.sample_rate, format='WAV', subtype='PCM_16')
                buffer.seek(0)
                return buffer.read()
            except torch.cuda.OutOfMemoryError:
                if torch.cuda.is_available():
                    torch.cuda.empty_cache()
                raise RuntimeError("CUDA Out of Memory encountered during speech synthesis. Fallback recommended.")
            except Exception as e:
                logger.error(f"Synthesis error: {e}", exc_info=True)
                raise e

model_mgr = ModelManager()

# Load emotion prompt map
EMOTION_PROMPTS_PATH = os.path.join(os.path.dirname(__file__), "emotion_prompts.json")
def load_emotion_prompts() -> Dict[str, Any]:
    if os.path.exists(EMOTION_PROMPTS_PATH):
        try:
            with open(EMOTION_PROMPTS_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            logger.warning(f"Error loading emotion prompts JSON: {e}")
    return {}

EMOTION_MAP = load_emotion_prompts()

# Schemas
class SynthesizeRequest(BaseModel):
    text: str = Field(..., description="The sentence to synthesize into speech")
    description: Optional[str] = Field(None, description="Natural language Parler description for speaker and style")
    emotion: Optional[str] = Field("cinematic", description="One of 25 JARVIS emotion styles")
    language: Optional[str] = Field("en", description="Target language (en, hi, te, etc.)")
    sarcasm_intensity: Optional[float] = Field(0.7, description="Sarcasm intensity factor 0.0 - 1.0")

class TestSampleRequest(BaseModel):
    emotion: str = Field("sarcastic", description="One of 25 emotion styles")
    language: Optional[str] = Field("en", description="Target language code")

# Sample sentences for verification testing
TEST_SAMPLES = {
    "sarcastic": {
        "en": "Remarkable. Your to-do list is beginning to look like a historical archive.",
        "hi": "अद्भुत। आपकी कार्य सूची अब एक ऐतिहासिक संग्रह जैसी लगने लगी है।",
        "te": "అద్భుతం. మీ పనుల జాబితా ఒక చారిత్రక ఆర్కైవ్ లాగా మారడం ప్రారంభమైంది."
    },
    "funny": {
        "en": "I checked the calendar twice, and surprisingly, tomorrow is still not a holiday.",
        "hi": "मैंने कैलेंडर दो बार जांचा, और आश्चर्यजनक रूप से कल भी छुट्टी नहीं है।",
        "te": "నేను క్యాలెండర్‌ను రెండుసార్లు తనిఖీ చేసాను, ఆశ్చర్యకరంగా రేపు కూడా సెలవు కాదు."
    },
    "emotional": {
        "en": "It takes genuine courage to face setbacks. Take a quiet breath; we will tackle this together.",
        "hi": "कठिनाइयों का सामना करने के लिए वास्तविक साहस चाहिए। एक गहरी सांस लें, हम इसे मिलकर संभालेंगे।",
        "te": "ఎదురుదెబ్బలను ఎదుర్కొనేందుకు నిజమైన ధైర్యం కావాలి. ప్రశాంతంగా శ్వాస తీసుకోండి, మనం కలిసి దీన్ని పరిష్కరిస్తాము."
    },
    "motivational": {
        "en": "Focus your energy, eliminate distractions, and push through. Every single rep counts.",
        "hi": "अपनी ऊर्जा केंद्रित करें, विकर्षणों को दूर करें और आगे बढ़ें। हर एक प्रयास मायने रखता है।",
        "te": "మీ శక్తిని కేంద్రీకరించండి, పరధ్యానాన్ని తొలగించండి మరియు ముందుకు సాగండి. ప్రతి ప్రయత్నం లెక్కించబడుతుంది."
    },
    "serious": {
        "en": "Critical system parameters require your immediate verification before deployment.",
        "hi": "तैनाती से पहले महत्वपूर्ण सिस्टम मापदंडों की तत्काल पुष्टि आवश्यक है।",
        "te": "సిస్టమ్ అమలు చేయడానికి ముందు క్లిష్టమైన పారామితులను వెంటనే ధృవీకరించాలి."
    },
    "calm": {
        "en": "All operations are synchronized and running smoothly. Take your time.",
        "hi": "सभी कार्य व्यवस्थित और सुचारू रूप से चल रहे हैं। अपना समय लें।",
        "te": "అన్ని కార్యకలాపాలు సమకాలీకరించబడ్డాయి మరియు సజావుగా సాగుతున్నాయి. ప్రశాంతంగా ఉండండి."
    },
    "excited": {
        "en": "Incredible milestone achieved! Every single planned objective has been completely shattered today!",
        "hi": "अविश्वसनीय मील का पत्थर हासिल हुआ! आज के सभी निर्धारित लक्ष्य शानदार ढंग से पूरे हुए!",
        "te": "నమ్మశక్యం కాని మైలురాయి సాధించబడింది! ఈ రోజు ప్రణాళిక చేసిన ప్రతి లక్ష్యం ఘనంగా పూర్తయింది!"
    }
}

@app.get("/health")
@app.get("/status")
@app.get("/")
def get_health():
    hf_tok = get_hf_token()
    has_token = bool(hf_tok)
    is_gated = "HUGGINGFACE_AUTH_REQUIRED" in (model_mgr.load_error or "")
    
    return {
        "status": "online",
        "engine": "Indic Parler-TTS",
        "model_id": MODEL_ID,
        "model_loaded": model_mgr.model is not None,
        "is_loading": model_mgr.is_loading,
        "load_error": model_mgr.load_error,
        "is_auth_required": is_gated or not has_token,
        "has_hf_token": has_token,
        "load_time_seconds": model_mgr.load_time,
        "device": model_mgr.device,
        "gpu_accelerated": model_mgr.device.startswith("cuda"),
        "sample_rate": model_mgr.sample_rate,
        "cache_directory": DEFAULT_CACHE_DIR,
        "cache_size_mb": model_mgr.get_cache_size_mb(),
        "supported_languages": ["en", "hi", "te", "ta", "kn", "mr", "bn", "gu", "ml", "or", "pa", "ur"]
    }

class TokenRequest(BaseModel):
    token: str = Field(..., description="Hugging Face access token (hf_...)")

@app.post("/token")
def set_hf_token(req: TokenRequest):
    tok = (req.token or "").strip()
    if not tok.startswith("hf_"):
        raise HTTPException(status_code=400, detail="Invalid token. Hugging Face tokens begin with 'hf_'")
    
    os.environ["HF_TOKEN"] = tok
    os.environ["HUGGING_FACE_HUB_TOKEN"] = tok

    # Save to .env
    try:
        lines = []
        if os.path.exists(ENV_PATH):
            with open(ENV_PATH, "r", encoding="utf-8") as f:
                lines = f.readlines()
        
        found = False
        new_lines = []
        for line in lines:
            if line.strip().startswith("HF_TOKEN="):
                new_lines.append(f"HF_TOKEN={tok}\n")
                found = True
            else:
                new_lines.append(line)
        if not found:
            new_lines.append(f"\nHF_TOKEN={tok}\n")
        
        with open(ENV_PATH, "w", encoding="utf-8") as f:
            f.writelines(new_lines)
    except Exception as e:
        logger.warning(f"Could not persist HF_TOKEN to .env: {e}")

    # Reset load error
    model_mgr.load_error = None
    return {"success": True, "message": "Hugging Face access token saved successfully."}

@app.get("/emotions")
def get_emotions():
    return {
        "count": len(EMOTION_MAP),
        "emotions": EMOTION_MAP
    }

@app.post("/load")
def trigger_model_load():
    if model_mgr.model is not None:
        return {"success": True, "message": "Model is already initialized in memory.", "device": model_mgr.device}
    model_mgr.start_background_load()
    return {
        "success": True,
        "message": "Indic Parler-TTS model download & loading initiated in background.",
        "device": model_mgr.device,
        "is_loading": True
    }

@app.post("/synthesize")
def synthesize_speech(req: SynthesizeRequest):
    if not req.text or not req.text.strip():
        raise HTTPException(status_code=400, detail="Text field cannot be empty.")

    # Determine description
    desc = req.description
    if not desc:
        emotion_info = EMOTION_MAP.get(req.emotion, EMOTION_MAP.get("cinematic", {}))
        desc = emotion_info.get("description", "A mature male speaker with a clear, composed and natural voice.")
        
        # Add language nuance
        lang = req.language or "en"
        if lang == "hi":
            desc += " He speaks fluent and refined Hindi with natural native cadence."
        elif lang == "te":
            desc += " He speaks fluent and refined Telugu with clear pronunciation and natural native cadence."
        elif lang == "ta":
            desc += " He speaks fluent and refined Tamil with natural native cadence."
        elif lang == "kn":
            desc += " He speaks fluent and refined Kannada with natural native cadence."
        elif lang == "mr":
            desc += " He speaks fluent and refined Marathi with natural native cadence."
        elif lang == "bn":
            desc += " He speaks fluent and refined Bengali with natural native cadence."

        if req.emotion in ["sarcastic", "dry_humour"] and (req.sarcasm_intensity or 0.7) > 0.8:
            desc += " Delivering with noticeable dry British-style irony and sharp wit."

    try:
        wav_bytes = model_mgr.synthesize(req.text.strip(), desc)
        return Response(content=wav_bytes, media_type="audio/wav")
    except Exception as e:
        logger.error(f"Synthesize endpoint error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/test_sample")
def test_sample(req: TestSampleRequest):
    emo = req.emotion.lower()
    lang = req.language or "en"
    samples_for_emo = TEST_SAMPLES.get(emo, TEST_SAMPLES.get("sarcastic"))
    sample_text = samples_for_emo.get(lang, samples_for_emo.get("en"))

    emotion_info = EMOTION_MAP.get(emo, EMOTION_MAP.get("cinematic", {}))
    desc = emotion_info.get("description", "A mature male speaker with a clear and expressive voice.")
    if lang == "hi":
        desc += " He speaks fluent Hindi with natural native cadence."
    elif lang == "te":
        desc += " He speaks fluent Telugu with clear pronunciation."

    try:
        wav_bytes = model_mgr.synthesize(sample_text, desc)
        return Response(content=wav_bytes, media_type="audio/wav")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("TTS_PORT", "8000"))
    uvicorn.run(app, host="127.0.0.1", port=port)

