import { useCallback, useEffect, useRef, useState } from "react";

const SPEECH_LANG_KEY = "acadai_voice_lang";
const AUTO_SUBMIT_KEY = "acadai_voice_autosubmit";
const AUTO_SPEAK_KEY = "acadai_voice_autospeak";

export function cleanTextForSpeech(markdown = "") {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[PDF Page[^\]]*\]/gi, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>|]+/g, " ")
    .replace(/^\s*[-+•]\s+/gm, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function getSpeechRecognitionCtor() {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export default function useVoiceAssistant({ onTranscriptFinal, onNotify } = {}) {
  const recognitionRef = useRef(null);
  const finalBufferRef = useRef("");
  const lastHeardRef = useRef("");

  const [sttSupported] = useState(() => Boolean(getSpeechRecognitionCtor()));
  const [ttsSupported] = useState(
    () => typeof window !== "undefined" && "speechSynthesis" in window
  );

  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [voiceError, setVoiceError] = useState("");
  const [speakingId, setSpeakingId] = useState(null);

  const [voiceLang, setVoiceLangState] = useState(
    () => localStorage.getItem(SPEECH_LANG_KEY) || "en-IN"
  );
  const [autoSubmit, setAutoSubmitState] = useState(() => {
    const saved = localStorage.getItem(AUTO_SUBMIT_KEY);
    return saved === null ? true : saved === "true";
  });
  const [autoSpeak, setAutoSpeakState] = useState(() => {
    const saved = localStorage.getItem(AUTO_SPEAK_KEY);
    return saved === null ? true : saved === "true";
  });

  const setVoiceLang = (lang) => {
    setVoiceLangState(lang);
    localStorage.setItem(SPEECH_LANG_KEY, lang);
  };

  const setAutoSubmit = (val) => {
    setAutoSubmitState(val);
    localStorage.setItem(AUTO_SUBMIT_KEY, String(val));
  };

  const setAutoSpeak = (val) => {
    setAutoSpeakState(val);
    localStorage.setItem(AUTO_SPEAK_KEY, String(val));
  };

  const stopSpeaking = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
  }, []);

  const speakText = useCallback(
    (id, rawText) => {
      if (!ttsSupported) {
        onNotify?.("Text-to-speech is not supported in this browser.", "error");
        return;
      }
      // Clicking Listen on the active message stops playback
      if (speakingId === id) {
        stopSpeaking();
        return;
      }
      stopSpeaking();

      const spoken = cleanTextForSpeech(rawText);
      if (!spoken) return;

      const utterance = new SpeechSynthesisUtterance(spoken);
      utterance.lang = voiceLang;
      utterance.rate = 1.0;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => v.lang.toLowerCase() === voiceLang.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith("en-in")) ||
        voices.find((v) => v.lang.toLowerCase().startsWith("en"));
      if (preferred) utterance.voice = preferred;

      utterance.onstart = () => setSpeakingId(id);
      utterance.onend = () => setSpeakingId((cur) => (cur === id ? null : cur));
      utterance.onerror = () => setSpeakingId((cur) => (cur === id ? null : cur));

      window.speechSynthesis.speak(utterance);
    },
    [ttsSupported, speakingId, stopSpeaking, voiceLang, onNotify]
  );

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // already stopped
      }
    }
    setIsListening(false);
  }, []);

  const cancelListening = useCallback(() => {
    finalBufferRef.current = "";
    lastHeardRef.current = "";
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
    setInterimText("");
    setVoiceError("");
  }, []);

  const startListening = useCallback(
    ({ onUpdateText, onAutoSend } = {}) => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        const msg =
          "Voice input requires Chrome, Edge, or another browser supporting the Web Speech API.";
        setVoiceError(msg);
        onNotify?.(msg, "error");
        return;
      }

      // Stop any ongoing speech playback so mic doesn't record the assistant
      stopSpeaking();
      setVoiceError("");
      setInterimText("");
      finalBufferRef.current = "";
      lastHeardRef.current = "";

      const recognition = new Ctor();
      recognition.lang = voiceLang;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event) => {
        let interim = "";
        let finalized = finalBufferRef.current;
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const transcript = event.results[i][0]?.transcript || "";
          if (event.results[i].isFinal) {
            finalized = `${finalized} ${transcript}`.trim();
          } else {
            interim += transcript;
          }
        }
        finalBufferRef.current = finalized;
        const combined = `${finalized} ${interim}`.trim();
        lastHeardRef.current = combined;
        setInterimText(combined);
        onUpdateText?.(combined);
      };

      recognition.onerror = (event) => {
        let msg = "Voice recognition encountered an error.";
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          msg = "Microphone permission denied. Please allow microphone access in your browser.";
        } else if (event.error === "no-speech") {
          msg = "No speech detected. Try speaking closer to your microphone.";
        } else if (event.error === "audio-capture") {
          msg = "No microphone found. Please connect a microphone and try again.";
        } else if (event.error === "network") {
          msg = "Speech recognition network error. Check your internet connection.";
        } else if (event.error === "aborted") {
          return;
        }
        setVoiceError(msg);
        onNotify?.(msg, "error");
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
        const heard = (finalBufferRef.current || lastHeardRef.current || "").trim();
        setInterimText("");
        if (heard) {
          onTranscriptFinal?.(heard);
          if (autoSubmit && heard.length >= 3 && onAutoSend) {
            onAutoSend(heard);
          }
        }
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch {
        const msg = "Could not start the microphone. Please try again.";
        setVoiceError(msg);
        onNotify?.(msg, "error");
        setIsListening(false);
      }
    },
    [voiceLang, autoSubmit, stopSpeaking, onTranscriptFinal, onNotify]
  );

  // Clean up mic and speech synthesis when component unmounts
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  return {
    sttSupported,
    ttsSupported,
    isListening,
    interimText,
    voiceError,
    speakingId,
    voiceLang,
    setVoiceLang,
    autoSubmit,
    setAutoSubmit,
    autoSpeak,
    setAutoSpeak,
    startListening,
    stopListening,
    cancelListening,
    speakText,
    stopSpeaking,
  };
}
