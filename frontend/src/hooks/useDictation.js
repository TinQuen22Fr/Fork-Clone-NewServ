/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 *
 * Dictée vocale partagée (extraite de pages/Chat.jsx sans changement de
 * comportement) : reconnaissance natale du navigateur en premier choix,
 * repli sur un enregistrement envoyé à POST /stt (Whisper).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import api, { formatApiError } from "@/lib/api";

/**
 * @param onText  recoit chaque segment transcrit (texte deja nettoye)
 * @param onError recoit un message d'erreur lisible
 */
export default function useDictation({ onText, onError } = {}) {
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const recognitionRef = useRef(null);
  const recorderRef = useRef(null);

  // Les rappels changent a chaque rendu : on les lit via une ref pour que
  // toggleDictation reste stable sans jamais utiliser une version perimee.
  const cbRef = useRef({ onText, onError });
  cbRef.current = { onText, onError };

  const emit = useCallback((chunk) => {
    const clean = (chunk || "").trim();
    if (!clean) return;
    cbRef.current.onText?.(clean);
  }, []);

  const fail = useCallback((msg) => {
    cbRef.current.onError?.(msg);
  }, []);

  // 1er choix : dictée native du navigateur (gratuite, instantanée).
  const startNativeDictation = useCallback(() => {
    const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Ctor) return false;
    const rec = new Ctor();
    rec.lang = navigator.language || "fr-FR";
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i += 1) {
        if (e.results[i].isFinal) emit(e.results[i][0].transcript);
      }
    };
    rec.onerror = (e) => {
      if (e.error !== "aborted") fail(`Dictée : ${e.error}`);
      setListening(false);
    };
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    rec.start();
    setListening(true);
    return true;
  }, [emit, fail]);

  // Repli : on enregistre l'audio et le backend le transcrit (Whisper).
  const startRecordingFallback = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setListening(false);
        if (!chunks.length) return;
        setTranscribing(true);
        try {
          const form = new FormData();
          form.append(
            "audio",
            new Blob(chunks, { type: "audio/webm" }),
            "dictee.webm"
          );
          const { data } = await api.post("/stt", form, {
            headers: { "Content-Type": "multipart/form-data" },
          });
          emit(data.text);
        } catch (err) {
          fail(formatApiError(err));
        } finally {
          setTranscribing(false);
        }
      };
      recorderRef.current = rec;
      rec.start();
      setListening(true);
    } catch (_) {
      fail("Micro inaccessible : autorise l'accès au microphone.");
    }
  }, [emit, fail]);

  const toggleDictation = useCallback(() => {
    if (listening) {
      recognitionRef.current?.stop();
      recorderRef.current?.stop();
      recognitionRef.current = null;
      setListening(false);
      return;
    }
    if (!startNativeDictation()) startRecordingFallback();
  }, [listening, startNativeDictation, startRecordingFallback]);

  // Demontage pendant une dictee : on coupe le micro.
  useEffect(
    () => () => {
      recognitionRef.current?.stop();
      recorderRef.current?.stop();
    },
    []
  );

  return { listening, transcribing, toggleDictation };
}
