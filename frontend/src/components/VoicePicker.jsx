/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 * Logiciel libre sous GNU GPL v3 — voir LICENSE.
 */
import React, { useEffect, useState } from "react";
import api from "@/lib/api";
import { speak, stopSpeech, getVoice, setVoice as persistVoice } from "@/lib/tts";
import { Volume2, Loader2 } from "lucide-react";
import QfSelect from "@/components/QfSelect";

// Voix mises en avant : Kokoro (local) puis voix neurales edge-tts gratuites.
const PINNED = [
  "kokoro:ff_siwis",
  "fr-FR-DeniseNeural",
  "fr-FR-HenriNeural",
  "fr-FR-VivienneMultilingualNeural",
  "fr-CA-SylvieNeural",
];

export const VoicePicker = () => {
  const [open, setOpen] = useState(false);
  const [voices, setVoices] = useState([]);
  const [provider, setProvider] = useState("");
  const [voice, setVoice] = useState(() => getVoice() || "");
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (!open || voices.length) return;
    setLoading(true);
    api
      .get("/tts/voices", { params: { locale: "fr" } })
      .then(({ data }) => {
        const names = (data.voices || []).map((v) => v.short_name);
        const engines = data.engines || [];
        const pinned = engines.includes("kokoro")
          ? PINNED
          : PINNED.filter((v) => !v.startsWith("kokoro:"));
        const merged = [...new Set([...pinned, ...names])];
        setVoices(merged);
        setProvider(data.provider || "");
        if (!voice) setVoice(data.default || merged[0] || "");
      })
      .catch(() => setVoices(PINNED))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const pick = (v) => {
    setVoice(v);
    persistVoice(v);
    stopSpeech();
  };

  const test = async () => {
    setTesting(true);
    try {
      await speak("Bonjour, je suis la voix de la Forge.", {
        id: "preview",
        voice: voice || undefined,
        onEnd: () => setTesting(false),
      });
    } catch (e) {
      setTesting(false);
      if (e?.name !== "CanceledError" && e?.code !== "ERR_CANCELED") {
         
        window.alert(`Test de voix impossible : ${e?.ttsDetail || e?.message || "erreur inconnue"}`);
      }
    }
  };

  return (
    <div className="relative flex-shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`btn-ghost border ${
          open
            ? "border-[#27d5f6] text-[#27d5f6]"
            : "border-[#2a2f6e] hover:border-[#3b41a0] hover:text-white"
        }`}
        title={`Voix de lecture : ${voice || "par défaut"}`}
        data-testid="voice-picker-btn"
      >
        <Volume2 className="w-5 h-5" />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-30"
            role="button"
            tabIndex={-1}
            aria-label="Fermer le sélecteur de voix"
            onClick={() => setOpen(false)}
            onKeyDown={(e) => {
              if (e.key === "Escape" || e.key === "Enter") setOpen(false);
            }}
            data-testid="voice-picker-backdrop"
          />
          <div
            className="qf-voice-panel absolute z-40 bottom-full mb-2 left-0 w-72 p-3 space-y-2"
            data-testid="voice-picker-menu"
          >
            <div className="qf-voice-ti">
              Voix de lecture {provider && `· ${provider}`}
            </div>
            {loading ? (
              <div className="flex items-center gap-2 text-xs text-gray-500 font-mono">
                <Loader2 className="w-3 h-3 animate-spin" /> chargement…
              </div>
            ) : (
              <QfSelect
                id="voice-select"
                value={voice}
                options={voices.map((v) => ({ v, label: v }))}
                onChange={(v) => pick(v)}
                testid="voice-select"
                ariaLabel="Voix de lecture"
                pillClass="qf-dlg-ctl"
                menuClass="qf-dlg-menu"
              />
            )}
            <button
              type="button"
              onClick={test}
              disabled={testing}
              className="qf-voice-test w-full text-xs flex items-center justify-center gap-2"
              data-testid="voice-test-btn"
            >
              {testing ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Volume2 className="w-3 h-3" />
              )}
              Écouter un extrait
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export default VoicePicker;
