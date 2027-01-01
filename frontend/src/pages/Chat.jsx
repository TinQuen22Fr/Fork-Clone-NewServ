/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 *
 * Ce programme est un logiciel libre : vous pouvez le redistribuer et/ou le
 * modifier selon les termes de la GNU General Public License telle que publiée
 * par la Free Software Foundation, soit la version 3, soit (à votre choix)
 * toute version ultérieure. Il est distribué SANS AUCUNE GARANTIE.
 * Voir le fichier LICENSE ou <https://www.gnu.org/licenses/>.
 */

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import api, { formatApiError, postSSE } from "@/lib/api";
import ChatMessage, { RobotHead } from "@/components/ChatMessage";
import LiveMessage from "@/components/LiveMessage";
import { toast } from "sonner";
import { STREAMING_SLOT_KEY } from "@/hooks/useStreamingMessage";
import {
  resetStream,
  appendStreamText,
  setStreamInfo,
  addStreamTool,
  startStreamStep,
  finishStreamStep,
  getStreamHasContent,
  subscribe as subscribeStream,
} from "@/lib/streamStore";
import {
  Plus,
  Send,
  Paperclip,
  FileText,
  Square,
  X,
  Cpu,
  Star,
  Mic,
  MicOff,
  Loader2,
  Github,
  GitFork,
  ShieldCheck,
  FileDown,
  Brain,
  Activity,
  RefreshCw,
  Info,
  Eye,
} from "lucide-react";
import GithubSaveDialog from "@/components/GithubSaveDialog";
import VoicePicker from "@/components/VoicePicker";
import { useTheme } from "@/hooks/useTheme";
import useDictation from "@/hooks/useDictation";
import EmptyChat from "@/components/chat/EmptyChat";
import MessagesSkeleton from "@/components/chat/MessagesSkeleton";
import ProjectLoading from "@/components/chat/ProjectLoading";
// EN SOMMEIL : Sidebar reste dans le depot (@/components/chat/Sidebar) mais
// n'est plus montee sur l'ecran projet. Reimporter pour la rebrancher.
import PreviewButton from "@/components/PreviewButton";
import { useChatHeaderSlot, useShell } from "@/context/ShellContext";
import { useProjectSession } from "@/context/SessionContext";
import EmojiPicker from "@/components/EmojiPicker";
import TicketsBoard from "@/components/TicketsBoard";
import ProjectPanel from "@/components/project/ProjectPanel";
import QfSelect from "@/components/QfSelect";

const MAX_ATTACHMENTS = 10;
const MAX_TOTAL_BYTES = 16 * 1024 * 1024;
const MAX_FAVORITES = 6;
const SECURITY_AUDIT_PROMPT = `Réalise un audit de sécurité défensif complet du code du workspace et des modifications récentes. Analyse les points suivants :
- Injection et validation des entrées (SQL, commandes, path traversal)
- Exposition de données sensibles (clés d'API, tokens, secrets hardcodés)
- Failles web courantes (XSS, CORS, gestion des sessions)
- Permissions et gestion des erreurs.

RÈGLE DE PERSISTANCE OBLIGATOIRE : le fichier AUDIT_SECURITE.md à la racine du projet est la base de référence exclusive de tout audit. Lis-le intégralement avant toute analyse. N'émets JAMAIS de nouvelle alerte sur un point déjà classé « ✅ Vulnérabilités résolues » ou « ⚪ Risque accepté par design (Machine dédiée / Mono-utilisateur) » dans ce fichier : ces points sont clos et ne doivent pas être ré-audités, sauf si tu détectes une régression technique explicite (le correctif a été supprimé, contourné ou cassé par une modification ultérieure du code). Concentre exclusivement ton analyse sur le code ajouté ou modifié depuis le 01/10/2026. Si une régression est détectée sur un point déjà clos, signale-la explicitement en la reliant à son identifiant d'origine (ex. « Régression sur C2 »). Mets à jour AUDIT_SECURITE.md en conséquence (nouvelle entrée ou réouverture argumentée d'un point, jamais une suppression silencieuse de l'historique).

Donne un rapport clair listant les risques identifiés par niveau de criticité et les correctifs concrets à appliquer.`;

export default function Chat() {
  const { user, authChecked, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  // Etat de navigation pose par le hub : conversation a ouvrir, projet a
  // reprendre, et eventuel premier message a envoyer.
  const { state: navState } = useLocation();
  const navRef = useRef(navState || {});
  // Le projet vient de l'URL (/chat/:project) : c'est la seule source de
  // verite. L'etat de navigation et la session restauree ne priment jamais.
  const { project: routeProjectParam } = useParams();
  const routeProject = routeProjectParam ? decodeURIComponent(routeProjectParam) : "";
  const { addOpenProject } = useShell();
  const [conversations, setConversations] = useState([]);

  /*
   * Session du projet courant : conversation active, fournisseur, modele,
   * effort et agent. Elle vit dans SessionContext, au-dessus des routes, donc
   * elle survit au remontage provoque par key={project} et se restitue
   * telle quelle en revenant sur l'onglet. Un projet ne voit jamais la
   * session d'un autre.
   */
  const [session, updateSession] = useProjectSession(routeProject);

  // L'id restaure vient de la session DU PROJET : il lui appartient deja, il
  // n'y a plus a verifier qu'il ne provient pas d'un autre onglet.
  const [activeId, setActiveId] = useState(
    () => navRef.current.convId || session.convId || null
  );
  // L'id restaure n'est validable qu'apres le chargement des conversations.
  const activeIdValidatedRef = useRef(false);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [attachments, setAttachments] = useState([]); // [{file, preview}]
  const [sending, setSending] = useState(false);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  // Pagination : le serveur ne renvoie que les MESSAGES_PAGE derniers messages ;
  // les plus anciens restent en base et se chargent a la demande.
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const olderLoadedRef = useRef(null); // id de la conv dont on a remonte l'historique
  const prevScrollHeightRef = useRef(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [ticketsOpen, setTicketsOpen] = useState(false);
  // Repli de la barre laterale (desktop) - memorise entre les sessions
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem("forge_sidebar_collapsed") === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("forge_sidebar_collapsed", sidebarCollapsed ? "1" : "0");
    } catch {
      /* stockage indisponible */
    }
  }, [sidebarCollapsed]);
  // Largeur max du contenu : pleine largeur quand la barre est repliee
  // Colonne de conversation centree, 860px au maximum (maquette projet V2).
  const wrapW = "max-w-[860px]";
  // Panneau du projet (apercu / code) : ferme par defaut, partage l'ecran avec
  // la conversation, extensible en pleine largeur.
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelFull, setPanelFull] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [regenerating, setRegenerating] = useState(false);
  const [models, setModels] = useState([]);
  const [refreshingModels, setRefreshingModels] = useState(false);
  const [autoChain, setAutoChain] = useState([]);
  const [agentNames, setAgentNames] = useState([]);

  /*
   * Fournisseur, modele, effort et agent sont lus dans la session du projet,
   * jamais dans un etat local : c'est ce qui garantit qu'un choix fait dans
   * un onglet n'atteint aucun autre, et qu'on le retrouve en revenant.
   * provider vaut "" quand rien n'a ete choisi — pas de repli silencieux.
   */
  const provider = session.provider;
  const modelOverride = session.model;
  const reasoningEffort = session.effort;
  const agent = session.agent;

  const AGENT_OPTIONS = [
    { v: "", label: "Aucun" },
    ...agentNames.map((n) => ({ v: n, label: n })),
  ];
  // Abonnement minimal : ne change qu'a la transition vide -> non vide.
  const streamingHasContent = useSyncExternalStore(
    subscribeStream,
    getStreamHasContent,
    getStreamHasContent
  );
  const [favorites, setFavorites] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("forge_favorites") || "[]");
    } catch (_) {
      return [];
    }
  });
  const [dragging, setDragging] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);
  // Sous-menu « Modèles » du menu « + » : null = replié, "" = liste des
  // providers ouverte, "<id>" = liste des modèles de ce provider ouverte.
  const [modelsSub, setModelsSub] = useState(null);
  const plusWrapRef = useRef(null);
  // Focus sur l'entree cochee (sinon la premiere) du sous-menu le plus profond.
  const focusDeepestSub = () => {
    const sub = [
      ...(plusWrapRef.current?.querySelectorAll(".qf-menu--sub") || []),
    ].pop();
    const item =
      sub?.querySelector('[aria-checked="true"]') ||
      sub?.querySelector('[role="menuitemradio"]');
    item?.focus({ preventScroll: true });
    item?.scrollIntoView({ block: "nearest" });
  };
  useEffect(() => {
    if (plusOpen && modelsSub !== null) focusDeepestSub();
  }, [plusOpen, modelsSub]);
  // Clavier du menu « + » : haut/bas dans le niveau courant, droite pour
  // entrer, gauche pour revenir, Echap pour fermer le niveau.
  const onPlusKeyDown = (e) => {
    const root = e.currentTarget;
    if (!plusOpen || !root.contains(e.target)) return;
    // Le panneau de voix a sa propre liste (QfSelect).
    if (e.target.closest('[data-testid="voice-picker-menu"]')) return;
    const level =
      e.target.closest('[role="menu"]') ||
      root.querySelector('[data-testid="plus-menu"]');
    if (!level) return;
    const inSub = level.classList.contains("qf-menu--sub");
    const inModels = level.classList.contains("qf-menu--sub2");
    const modelsBtn = root.querySelector('[data-testid="menu-models"]');

    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const items = [
        ...level.querySelectorAll('[role^="menuitem"]:not(:disabled)'),
      ].filter((el) => el.closest('[role="menu"]') === level);
      if (!items.length) return;
      const i = items.findIndex((el) => el.contains(e.target));
      const down = e.key === "ArrowDown";
      const next =
        i < 0
          ? down ? 0 : items.length - 1
          : (i + (down ? 1 : -1) + items.length) % items.length;
      items[next].focus({ preventScroll: true });
      items[next].scrollIntoView({ block: "nearest" });
    } else if (
      e.key === "ArrowRight" &&
      !inModels &&
      (inSub || e.target === modelsBtn)
    ) {
      e.preventDefault();
      if (inSub || modelsSub === null) e.target.click();
      requestAnimationFrame(focusDeepestSub);
    } else if (inSub && (e.key === "ArrowLeft" || e.key === "Escape")) {
      e.preventDefault();
      e.stopPropagation();
      if (inModels) {
        setModelsSub("");
      } else {
        setModelsSub(null);
        modelsBtn?.focus();
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setPlusOpen(false);
      setModelsSub(null);
      root.querySelector('[data-testid="plus-menu-btn"]')?.focus();
    }
  };
  const [githubOpen, setGithubOpen] = useState(false);
  const [forking, setForking] = useState(false);
  const [projectUrls, setProjectUrls] = useState({});
  // Memoire de contexte du projet actif (Fetcher) — bandeau discret.
  const [projectContext, setProjectContext] = useState(null);
  const [contextOpen, setContextOpen] = useState(false);
  const fileInputRef = useRef(null);
  // Rangee « Voix de lecture » du menu « + » : relaie le clic au VoicePicker.
  const voiceRowRef = useRef(null);
  const abortRef = useRef(null);
  // Vrai des que le tour a recu son evenement terminal : plus aucune
  // resynchronisation ni toast d'erreur ne doit suivre (Brique B).
  const terminalRef = useRef(false);
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [statusTurns, setStatusTurns] = useState([]);
  const [runningTurns, setRunningTurns] = useState([]);

  const activeConv = Array.isArray(conversations) ? conversations.find((c) => c.id === activeId) : null;

  // Verite du serveur sur le tour en cours : `sending` ne vaut que pour le flux
  // SSE local, et retombe a false des que ce flux est coupe (timeout, proxy,
  // veille) alors que la generation continue cote serveur. Seul `/chat/status`
  // dit si le tour tourne encore. L'interface attend tant que c'est le cas,
  // qu'il prenne deux minutes ou trois heures.
  const turnRunning = runningTurns.some(
    (t) => String(t.conversation_id) === String(activeId)
  );
  // « Agent attend » ne s'affiche que si l'agent attend reellement : ni flux
  // local en cours, ni tour en cours cote serveur.
  const busy = sending || turnRunning;

  // Un onglet ne s'ouvre que sur une action explicite : le projet demande par
  // l'URL. Aucune deduction a partir d'une conversation restauree, sans quoi le
  // projet d'une session precedente rouvrirait son onglet tout seul.
  useEffect(() => {
    if (routeProject) addOpenProject(routeProject);
  }, [routeProject, addOpenProject]);

  // La conversation ouverte est memorisee DANS la session du projet : elle
  // survit au rechargement et revient avec l'onglet, sans jamais s'appliquer
  // a un autre projet.
  useEffect(() => {
    if (!routeProject) return;
    if (activeId !== session.convId) updateSession({ convId: activeId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, routeProject]);

  // Initial load - fetch conversations
  useEffect(() => {
    if (user && user !== false && user !== null) {
      fetchConversations();
      fetchProjectUrls();
      loadModels();
      fetchStatusTurns();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // refresh=1 force le backend a re-interroger les catalogues des providers
  // (9Router & co) au lieu de servir son cache d'une heure.
  const loadModels = (force = false) => {
    if (force) setRefreshingModels(true);
    return api
      .get(force ? "/models?refresh=1" : "/models")
      .then(({ data }) => {
        setModels(data.providers || []);
        setAutoChain(data.auto?.chain || []);
      })
      .catch(() => {})
      .finally(() => setRefreshingModels(false));
  };

  // Cle localStorage pour ne JAMAIS reafficher en boucle un tour deja notifie
  // (fermeture de la banniere = memorisation definitive, meme apres reload).
  const SEEN_TURNS_KEY = "forge_seen_status_turns";
  const loadSeenTurns = () => {
    try {
      const raw = window.localStorage.getItem(SEEN_TURNS_KEY);
      return raw ? new Set(JSON.parse(raw)) : new Set();
    } catch {
      return new Set();
    }
  };
  const saveSeenTurns = (set) => {
    try {
      // On borne la taille pour ne pas accumuler indefiniment.
      const arr = Array.from(set).slice(-200);
      window.localStorage.setItem(SEEN_TURNS_KEY, JSON.stringify(arr));
    } catch {
      // Stockage indisponible (navigation privee, quota) : on ignore.
    }
  };
  const lastStatusFetchRef = useRef(0);
  const STATUS_MIN_INTERVAL_MS = 15000; // cooldown strict anti-spam reseau

  const fetchStatusTurns = (force = false) => {
    const now = Date.now();
    if (!force && now - lastStatusFetchRef.current < STATUS_MIN_INTERVAL_MS) {
      return;
    }
    lastStatusFetchRef.current = now;
    api
      // Endpoint secondaire non bloquant : timeout court (8 s) pour qu'il ne
      // pende jamais jusqu'au timeout global (60 s). Un echec reste silencieux.
      .get("/chat/status", { timeout: 8000 })
      .then(({ data }) => {
        const seen = loadSeenTurns();
        const turns = data?.turns || [];
        const running = data?.running || [];
        // On ne garde que les tours jamais notifies auparavant (par id de
        // conversation + horodatage de fin) pour eviter toute reapparition.
        const freshTurns = turns.filter((t) => {
          const key = `${t.conversation_id}:${t.created_at || ""}`;
          return !seen.has(key);
        });
        setStatusTurns(freshTurns);
        setRunningTurns(running);
      })
      .catch(() => {
        // Un echec reseau (timeout de 8 s quand la machine travaille) ne dit
        // rien de l'etat du serveur : on conserve l'etat precedent. Vider
        // runningTurns ici demontait l'effet de sondage, donc detruisait
        // l'intervalle qui seul rappelait cette fonction — plus rien ne la
        // relancait et l'affichage restait fige sur « Agent attend... ».
        // Seule une reponse valide peut faire passer la liste a vide.
      });
  };

  const dismissStatusBanner = () => {
    // Marque definitivement les tours affiches comme "deja vus" avant de
    // vider l'etat local, afin qu'un futur resync ne les re-propose jamais.
    const seen = loadSeenTurns();
    statusTurns.forEach((t) => {
      seen.add(`${t.conversation_id}:${t.created_at || ""}`);
    });
    saveSeenTurns(seen);
    setStatusTurns([]);
    // `runningTurns` n'est PAS vide ici : « marquer comme vu » ne porte que sur
    // la notification des tours termines. Un tour encore en cours cote serveur
    // le reste, et seule une reponse de /chat/status peut le retirer.
  };

  // Glisser-déposer d'un fichier n'importe où sur la fenêtre.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e) =>
      Array.from(e.dataTransfer?.types || []).includes("Files");
    const onEnter = (e) => {
      if (!hasFiles(e)) return;
      depth += 1;
      setDragging(true);
    };
    const onOver = (e) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const onLeave = () => {
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onDrop = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      acceptFiles(e.dataTransfer.files);
    };
    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragover", onOver);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("drop", onDrop);
    };
     
  }, []);

  // Load messages when active conv changes
  useEffect(() => {
    olderLoadedRef.current = null;
    setHasMore(false);
    if (activeId) loadMessages(activeId);
    else setMessages([]);
    // Rechargement voulu uniquement au changement de conversation active.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  // Mode autonome : on resynchronise avec le serveur UNIQUEMENT lors d'un
  // vrai retour d'absence (onglet reellement cache puis revisible pendant au
  // moins ABSENCE_MIN_MS), jamais sur un simple clic/changement de focus
  // interne a la page. Un cooldown reseau strict (fetchStatusTurns) protege
  // en plus contre tout spam de requetes.
  // Delai de grace : l'absence n'est "declenchee" qu'apres ABSENCE_GRACE_MS
  // d'onglet cache sans interruption. Si l'utilisateur revient avant, le
  // compte a rebours est annule et rien n'est declenche.
  const absenceTimerRef = useRef(null);
  const absenceFiredRef = useRef(false);
  const ABSENCE_GRACE_MS = 2 * 60 * 1000; // 2 minutes

  useEffect(() => {
    const clearAbsenceTimer = () => {
      if (absenceTimerRef.current) {
        clearTimeout(absenceTimerRef.current);
        absenceTimerRef.current = null;
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        if (absenceTimerRef.current || absenceFiredRef.current) return;
        absenceTimerRef.current = setTimeout(() => {
          absenceTimerRef.current = null;
          absenceFiredRef.current = true;
        }, ABSENCE_GRACE_MS);
        return;
      }
      // Retour a "visible" : on annule le compte a rebours en cours.
      clearAbsenceTimer();
      if (!absenceFiredRef.current) return; // revenu dans le delai : rien a faire
      absenceFiredRef.current = false;
      if (activeId) loadMessages(activeId);
      fetchStatusTurns();
      fetchConversations();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      clearAbsenceTimer();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  // Sondage de reprise. Il tourne en permanence et NON « tant qu'un tour est en
  // cours » : son declencheur ne doit pas dependre de son propre resultat, sans
  // quoi un echec reseau detruit l'intervalle qui seul pouvait le rallumer.
  // `fetchStatusTurns` porte son propre cooldown (15 s), donc une interrogation
  // reelle du serveur toutes les 16 s au plus. Le rechargement des messages,
  // lui, ne se declenche que lorsqu'un tour tourne effectivement.

  // Suivi du bas de conversation. Par defaut la vue reste collee au bas et
  // suit tout ce qui arrive : messages, fragments de reponse, lignes d'action.
  // Des que l'utilisateur remonte (molette, barre de defilement, geste
  // tactile, clavier : tous emettent un evenement 'scroll'), le suivi se coupe
  // et ne reprend que lorsqu'il revient de lui-meme en bas, ou clique la
  // fleche ronde de descente.
  const followBottomRef = useRef(true);

  const stickToBottom = (smooth = false) => {
    const el = messagesContainerRef.current;
    if (!el) return;
    // Instantane pendant le suivi : un 'smooth' a chaque fragment recu
    // cumulerait les animations et ferait glisser la vue en permanence.
    if (smooth) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    else el.scrollTop = el.scrollHeight;
  };

  const scrollToBottom = () => {
    followBottomRef.current = true;
    stickToBottom(true);
  };

  // Throttle via rAF + skip setState si valeur inchangee : evite Violation 'scroll'
  // et Forced reflow (lecture layout batchee a la frame suivante).
  const scrollRafRef = useRef(0);
  const handleMessagesScroll = () => {
    if (scrollRafRef.current) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = 0;
      const el = messagesContainerRef.current;
      if (!el) return;
      const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      const atBottom = distanceFromBottom <= BOTTOM_TOLERANCE_PX;
      // Le suivi ne vise jamais qu'une position : le bas. Tout defilement qui
      // s'en eloigne vient donc de l'utilisateur, quel qu'en soit le moyen.
      followBottomRef.current = atBottom;
      setShowScrollBottom((prev) => (prev === !atBottom ? prev : !atBottom));
    });
  };

  // Colle la vue au bas tant que le suivi est actif, streaming compris : le
  // contenu grandit sans repasser par [messages] (texte et blocs arrivent dans
  // LiveMessage), d'ou l'observation de la taille du conteneur interne.
  useEffect(() => {
    const el = messagesContainerRef.current;
    const inner = el?.firstElementChild;
    if (!el || !inner || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => {
      if (!followBottomRef.current) return;
      const sel = typeof window !== "undefined" ? window.getSelection?.() : null;
      // On ne deplace pas la vue sous une selection en cours : le suivi ne
      // doit pas lutter contre l'utilisateur.
      if (sel && !sel.isCollapsed && sel.anchorNode && el.contains(sel.anchorNode)) return;
      stickToBottom();
    });
    ro.observe(inner);
    return () => ro.disconnect();
  }, [activeId]);

  // Changer de conversation (ou de projet, qui remonte l'ecran) repart en bas,
  // suivi reactive.
  useEffect(() => {
    if (!activeId) return undefined;
    followBottomRef.current = true;
    // Defere au prochain paint : evite un reflow synchrone au mount.
    const raf = requestAnimationFrame(() => {
      stickToBottom();
      setShowScrollBottom(false);
    });
    return () => cancelAnimationFrame(raf);
  }, [activeId]);

  const fetchProjectUrls = async () => {
    try {
      const { data } = await api.get("/workspace/projects");
      const map = {};
      (data.projects || []).forEach((p) => {
        if (p.preview_url) map[p.name] = p.preview_url;
      });
      setProjectUrls(map);
    } catch (_) {
      /* non bloquant */
    }
  };

  const fetchConversations = async () => {
    try {
      const { data } = await api.get("/conversations");
      const list = Array.isArray(data) ? data : (data?.conversations || []);
      setConversations(list);
      // Au premier chargement seulement : la conversation memorisee peut
      // avoir ete supprimee ailleurs. On la purge alors pour ne pas rester
      // bloque sur un fil vide. Son appartenance au projet n'est plus a
      // verifier : la session est deja rangee par projet.
      if (!activeIdValidatedRef.current) {
        activeIdValidatedRef.current = true;
        setActiveId((cur) => {
          if (!cur) return cur;
          const conv = list.find((c) => c.id === cur);
          if (!conv) return null; // conversation supprimee ailleurs
          if (routeProject && (conv.project || "") !== routeProject) return null;
          return cur;
        });
      }
    } catch (e) {
      setError(formatApiError(e));
    }
  };

  // Reconciliateur : reconstruit la liste en conservant les REFERENCES des
  // messages inchanges, pour que React.memo(ChatMessage) court-circuite leur
  // re-rendu. Le backend renvoie des documents neufs a chaque poll (8s), donc
  // sans ceci chaque poll re-rendait toute la conversation (jusqu'a 2000 msg).
  const reconcileMessages = useCallback((prev, next) => {
    if (!Array.isArray(next)) return prev;
    if (!prev.length) return next;
    // Anti-regression d'affichage : si la liste serveur (next) est plus courte
    // que l'affichage courant (prev) et ne contient aucun des messages recents
    // de prev, c'est une resync partielle (flux coupe en plein vol). On ne doit
    // PAS ecraser le message deja affiche par une liste incomplete -> sinon le
    // debut de reponse « saute » sous les yeux de l'utilisateur.
    if (next.length < prev.length) {
      const nextIds = new Set(next.map((m) => m.id));
      const tail = prev.slice(next.length);
      const tailMissing = tail.every((m) => !nextIds.has(m.id));
      if (tailMissing) return prev;
    }
    const prevById = new Map();
    for (const m of prev) prevById.set(m.id, m);
    let changed = prev.length !== next.length;
    const merged = next.map((m, i) => {
      const old = prevById.get(m.id);
      if (!old) {
        changed = true;
        return m;
      }
      // Champs dont un changement doit forcer le re-rendu du message.
      const same =
        old.content === m.content &&
        (old.tool_steps === m.tool_steps ||
          (Array.isArray(old.tool_steps) && !old.tool_steps.length &&
           Array.isArray(m.tool_steps) && !m.tool_steps.length)) &&
        (old.steps === m.steps ||
          (Array.isArray(old.steps) && !old.steps.length &&
           Array.isArray(m.steps) && !m.steps.length)) &&
        old.feedback === m.feedback &&
        old.role === m.role &&
        old.updated_at === m.updated_at;
      if (same) {
        if (prev[i] !== old) changed = true;
        return old; // reference conservee -> memo efficace
      }
      changed = true;
      return m;
    });
    // Aucun changement ET meme ordre -> on garde le tableau precedent (ref stable).
    if (!changed) return prev;
    return merged;
  }, []);

  // 1ere page volontairement courte : c'est le rendu Markdown de chaque message
  // (et non le reseau) qui coute le plus a l'ouverture. Les pages suivantes
  // (bouton "anciens messages") restent a 150.
  const MESSAGES_FIRST_PAGE = 10;
  const MESSAGES_PAGE = 150;
// Tolerance pour considerer qu'on est "en bas" : un defilement fluide ne
// s'arrete jamais au pixel pres.
const BOTTOM_TOLERANCE_PX = 8;

  const loadMessages = async (cid) => {
    setLoadingMsgs(true);
    try {
      const { data } = await api.get(`/conversations/${cid}/messages`, {
        params: { limit: MESSAGES_FIRST_PAGE },
      });
      const list = Array.isArray(data) ? data : data?.messages || [];
      if (olderLoadedRef.current !== cid) {
        setHasMore(list.length >= MESSAGES_FIRST_PAGE);
      }
      setMessages((prev) => {
        // On conserve les anciens messages deja remontes par l'utilisateur :
        // le poll ne ramene que la derniere page et ne doit pas les effacer.
        const firstTs = list[0]?.created_at;
        const older =
          firstTs && olderLoadedRef.current === cid
            ? prev.filter(
                (m) =>
                  m.conversation_id === cid &&
                  !String(m.id).startsWith("tmp-") &&
                  m.created_at < firstTs
              )
            : [];
        return reconcileMessages(prev, older.length ? [...older, ...list] : list);
      });
    } catch (e) {
      // GET idempotent : un echec PUREMENT reseau (timeout axios 60 s,
      // micro-coupure, reveil d'onglet) ne doit PAS afficher de bandeau rouge.
      // Le retry axios a deja tente sa chance ; on resynchronisera au prochain
      // poll. Seules les vraies erreurs metier (404, 500, auth) sont affichees.
      const isNetwork =
        e?.code === "ERR_NETWORK" ||
        e?.code === "ECONNABORTED" ||
        e?.message === "Network Error" ||
        (typeof e?.message === "string" &&
          (e.message.includes("timeout") || e.message.includes("Failed to fetch")));
      if (isNetwork) {
        console.warn("[loadMessages] echec reseau silencieux, resync au prochain poll:", e?.message);
      } else {
        setError(formatApiError(e));
      }
    } finally {
      setLoadingMsgs(false);
    }
  };

  const loadOlderMessages = async () => {
    if (!activeId || loadingOlder) return;
    const first = messages.find((m) => !String(m.id).startsWith("tmp-"));
    if (!first?.created_at) return;
    setLoadingOlder(true);
    try {
      const { data } = await api.get(`/conversations/${activeId}/messages`, {
        params: { limit: MESSAGES_PAGE, before: first.created_at },
      });
      const list = Array.isArray(data) ? data : data?.messages || [];
      setHasMore(list.length >= MESSAGES_PAGE);
      if (!list.length) return;
      olderLoadedRef.current = activeId;
      const el = messagesContainerRef.current;
      prevScrollHeightRef.current = el ? el.scrollHeight : null;
      setMessages((prev) => {
        const ids = new Set(prev.map((m) => m.id));
        return [...list.filter((m) => !ids.has(m.id)), ...prev];
      });
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setLoadingOlder(false);
    }
  };

  // Apres l'ajout d'anciens messages en haut, on garde la vue ou elle etait
  // (sinon le contenu "saute" vers le haut de la liste).
  useLayoutEffect(() => {
    const prevH = prevScrollHeightRef.current;
    if (prevH == null) return;
    prevScrollHeightRef.current = null;
    const el = messagesContainerRef.current;
    if (el) el.scrollTop += el.scrollHeight - prevH;
  }, [messages]);

  const newConversation = async () => {
    try {
      const { data } = await api.post("/conversations", { title: "New Chat" });
      setConversations((prev) => [data, ...prev]);
      setActiveId(data.id);
      setMessages([]);
      setSidebarOpen(false);
    } catch (e) {
      setError(formatApiError(e));
    }
  };

  // Fetcher : récupère la mémoire de contexte du projet actif (snapshot + faits
  // mémorisés) dès qu'on ouvre une conversation rattachée à un projet.
  useEffect(() => {
    const pid = activeConv?.project;
    if (!pid) {
      setProjectContext(null);
      return;
    }
    let cancelled = false;
    api
      .get(`/context/${encodeURIComponent(pid)}`)
      .then(({ data }) => {
        if (!cancelled) setProjectContext(data);
      })
      .catch(() => {
        if (!cancelled) setProjectContext(null);
      });
    return () => {
      cancelled = true;
    };
  }, [activeConv?.project]);

  /*
   * Reprise de l'etat pose par le hub : conversation deja creee, ou projet a
   * rouvrir, plus l'eventuel premier message a envoyer.
   *
   * Pilote par l'etat, et non par un verrou « deja resolu » : tant qu'aucune
   * conversation n'est ouverte, la resolution reste possible. L'ancien
   * navResolvedRef etait pose AVANT que la creation n'aboutisse, si bien
   * qu'un echec condamnait l'ecran a rester vide jusqu'au rechargement.
   * Seuls demeurent deux garde-fous etroits : un envoi unique du premier
   * message, et une creation a la fois.
   */
  const promptSentRef = useRef(false);
  const creatingConvRef = useRef(false);
  useEffect(() => {
    const { convId, previewUrl, initialPrompt } = navRef.current || {};
    const project = routeProject || navRef.current?.project || "";
    if (!project && !convId) return;
    if (project && previewUrl) {
      setProjectUrls((prev) => ({ ...prev, [project]: previewUrl }));
    }
    if (project) addOpenProject(project);

    // Une conversation est deja ouverte (restauree depuis la session du
    // projet, ou resolue a l'instant) : rien a faire.
    if (activeId) return;

    if (convId) {
      setMessages([]);
      setActiveId(convId);
      if (initialPrompt && !promptSentRef.current) {
        promptSentRef.current = true;
        sendMessage(null, { text: initialPrompt, convId });
      }
      return;
    }

    // Reouverture par projet : il faut la liste des conversations pour savoir
    // si un fil existe deja (activeIdValidatedRef passe a true apres le GET).
    if (!activeIdValidatedRef.current) return;
    const existing = conversations.find((c) => c.project === project);
    if (existing) {
      setMessages([]);
      setActiveId(existing.id);
      return;
    }
    if (creatingConvRef.current) return;
    creatingConvRef.current = true;
    api
      .post("/conversations", { title: project, project })
      .then(({ data }) => {
        setConversations((prev) => [data, ...prev]);
        setMessages([]);
        setActiveId(data.id);
      })
      .catch((e) => setError(formatApiError(e)))
      // Un echec peut etre retente au prochain changement d'etat, sans F5.
      .finally(() => {
        creatingConvRef.current = false;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversations, routeProject, activeId]);

  const forkConversation = async () => {
    if (!activeId) return;
    setForking(true);
    setError("");
    try {
      const { data } = await api.post(`/conversations/${activeId}/fork`);
      setConversations((prev) => [data, ...prev]);
      setActiveId(data.id);
      setSidebarOpen(false);
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setForking(false);
      setPlusOpen(false);
    }
  };

  const deleteMessage = async (messageId) => {
    if (!activeId) return;
    if (!window.confirm("Supprimer définitivement ce message ?")) return;
    try {
      await api.delete(`/conversations/${activeId}/messages/${messageId}`);
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    } catch (e) {
      setError(formatApiError(e));
    }
  };

  const deleteConversation = async (cid) => {
    if (!window.confirm("Delete this conversation?")) return;
    try {
      await api.delete(`/conversations/${cid}`);
      setConversations((prev) => prev.filter((c) => c.id !== cid));
      if (activeId === cid) {
        setActiveId(null);
        setMessages([]);
      }
    } catch (e) {
      setError(formatApiError(e));
    }
  };

  const startRename = (c, e) => {
    e?.stopPropagation();
    setEditingId(c.id);
    setEditingTitle(c.title || "");
  };

  const cancelRename = () => {
    setEditingId(null);
    setEditingTitle("");
  };

  const submitRename = async (cid, e) => {
    e?.preventDefault();
    e?.stopPropagation();
    const title = editingTitle.trim();
    if (!title) {
      cancelRename();
      return;
    }
    setConversations((prev) =>
      prev.map((c) => (c.id === cid ? { ...c, title } : c))
    );
    cancelRename();
    try {
      await api.patch(`/conversations/${cid}`, { title });
    } catch (e2) {
      setError(formatApiError(e2));
      fetchConversations();
    }
  };

  const regenerate = async (message) => {
    if (regenerating || sending) return;
    setRegenerating(true);
    setError("");
    try {
      const { data } = await api.post("/chat/regenerate", {
        conversation_id: activeId,
        provider,
        model: modelOverride || null,
        reasoning_effort:
          reasoningEffort && reasoningEffort !== "auto" ? reasoningEffort : null,
        agent: agent || null,
      });
      setMessages((prev) => {
        const copy = [...prev];
        const idx = copy.findIndex((m) => m.id === message.id);
        if (idx !== -1) copy[idx] = data.ai_message;
        else copy.push(data.ai_message);
        return copy;
      });
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setRegenerating(false);
    }
  };

  const submitFeedback = async (message, value) => {
    const newVal = message.feedback === value ? null : value;
    setMessages((prev) =>
      prev.map((m) => (m.id === message.id ? { ...m, feedback: newVal } : m))
    );
    try {
      await api.patch(`/messages/${message.id}/feedback`, { feedback: newVal });
    } catch (e) {
      setError(formatApiError(e));
    }
  };

  const handleRollbackStep = async (_messageId) => {
    const project = activeConv?.project;
    if (!project) {
      setError("Aucun projet actif pour le rollback.");
      return;
    }
    setNotice("Restauration du workspace en cours...");
    try {
      await api.post(`/workspace/projects/${encodeURIComponent(project)}/rollback`);
      setNotice("Workspace restaure au dernier snapshot. Rechargement des messages...");
      if (activeId) await loadMessages(activeId);
      else setMessages((prev) => [...prev]);
    } catch (e) {
      setError(formatApiError(e));
      setNotice("");
    }
  };

  const acceptFiles = (list) => {
    const incoming = Array.from(list || []);
    if (!incoming.length) return;
    setAttachments((prev) => {
      const room = MAX_ATTACHMENTS - prev.length;
      if (room <= 0) {
        setError(`Maximum ${MAX_ATTACHMENTS} fichiers par message.`);
        return prev;
      }
      const kept = [];
      let total = prev.reduce((sum, a) => sum + a.file.size, 0);
      for (const f of incoming.slice(0, room)) {
        if (total + f.size > MAX_TOTAL_BYTES) {
          setError("Pièces jointes trop lourdes au total (max 16 Mo).");
          break;
        }
        total += f.size;
        kept.push({ file: f, preview: null, id: `${f.name}-${f.size}-${Math.random()}` });
      }
      if (incoming.length > room) {
        setError(`Maximum ${MAX_ATTACHMENTS} fichiers par message.`);
      }
      // Vignettes pour les images : differees hors du handler onChange pour
      // ne pas bloquer le thread (Violation 'change' ~270ms). readAsDataURL
      // declenche une allocation + encodage base64 couteux au setup.
      const toThumb = kept.filter((att) => att.file.type.startsWith("image/"));
      if (toThumb.length) {
        setTimeout(() => {
          toThumb.forEach((att) => {
            const reader = new FileReader();
            reader.onload = (ev) =>
              setAttachments((cur) =>
                cur.map((a) => (a.id === att.id ? { ...a, preview: ev.target.result } : a))
              );
            reader.readAsDataURL(att.file);
          });
        }, 0);
      }
      return [...prev, ...kept];
    });
  };

  const onPickFile = (e) => {
    acceptFiles(e.target.files);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeAttachment = (id) =>
    setAttachments((prev) => prev.filter((a) => a.id !== id));

  const clearAttachments = () => {
    setAttachments([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const abortRequest = () => {
    abortRef.current?.abort();
    abortRef.current = null;
  };

  const sendMessage = async (e, overrides = {}) => {
    e?.preventDefault();
    if (sending) return;
    const trimmed = (overrides.text ?? text).trim();
    if (!trimmed && !attachments.length) return;
    // Pas de repli silencieux : sans fournisseur choisi, on le dit au lieu
    // d'en imposer un a l'insu de l'utilisateur.
    if (!provider) {
      setError("Choisis un fournisseur avant d'envoyer (menu « Fournisseur »).");
      return;
    }
    setError("");

    let convId = overrides.convId ?? activeId;
    if (!convId) {
      try {
        const { data } = await api.post("/conversations", { title: "New Chat" });
        setConversations((prev) => [data, ...prev]);
        convId = data.id;
        setActiveId(convId);
      } catch (err) {
        setError(formatApiError(err));
        return;
      }
    }

    // Optimistic user message
    const optimisticUser = {
      id: `tmp-${Date.now()}`,
      conversation_id: convId,
      role: "user",
      content:
        trimmed ||
        (attachments.length > 1
          ? `(${attachments.length} fichiers : ${attachments
              .map((a) => a.file.name)
              .join(", ")})`
          : `(fichier : ${attachments[0]?.file.name})`),
      has_image: attachments.some((a) => a.file.type.startsWith("image/")),
      attachments: attachments.map((a) => ({ name: a.file.name })),
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    const sentText = trimmed;
    const sentFiles = attachments.map((a) => a.file);
    setText("");
    clearAttachments();
    setSending(true);

    const controller = new AbortController();
    abortRef.current = controller;
    terminalRef.current = false;
    resetStream();
    try {
      const form = new FormData();
      form.append("conversation_id", convId);
      form.append("text", sentText);
      sentFiles.forEach((f) => form.append("files", f));
      form.append("provider", provider);
      if (modelOverride) form.append("model", modelOverride);
      if (reasoningEffort && reasoningEffort !== "auto")
        form.append("reasoning_effort", reasoningEffort);
      if (agent) form.append("agent", agent);

      await postSSE("/chat/stream", form, {
        signal: controller.signal,
        onEvent: ({ event, data }) => {
          if (event === "user_message") {
            setMessages((prev) =>
              prev.map((m) => (m.id === optimisticUser.id ? data : m))
            );
            optimisticUser.id = data.id;
          } else if (event === "delta") {
            appendStreamText(data.text);
          } else if (event === "start") {
            setStreamInfo({ provider: data.provider, model: data.model });
          } else if (event === "tool") {
            addStreamTool(data);
            // Garde-fou visible : le backend marque `denied: true` quand la
            // sandbox systeme ou un chemin interdit a bloque l'outil. On
            // affiche un toast rouge explicite.
            if (data?.denied) {
              const firstLine = (data.output || "")
                .split("\n")[0]
                .replace(/^Refus[eé]\s*(\(sandbox\))?\s*:\s*/i, "")
                .slice(0, 180);
              toast.error(
                `Action refusée (${data.tool || "outil"})`,
                {
                  description:
                    firstLine ||
                    "L'agent a tenté une action hors de sa zone de travail.",
                  duration: 6000,
                }
              );
            }
          } else if (event === "step_start") {
            // Nouvelle etape : cadre distinct cote rendu.
            startStreamStep(data.index);
          } else if (event === "step_done") {
            // Etape validee et deja persistee cote serveur : on fige le cadre.
            finishStreamStep(data.step);
          } else if (event === "error") {
            setError(
              typeof data.detail === "string" && data.detail.trim()
                ? data.detail
                : "Erreur du serveur pendant la génération."
            );
          } else if (event === "done") {
            setMessages((prev) =>
              prev.some((m) => m.id === data.id)
                ? prev.map((m) => (m.id === data.id ? data : m))
                : [...prev, data]
            );
            resetStream();
            terminalRef.current = true;
          } else if (event === "finished") {
            // Fin de flux explicite (Brique B) : le tour est clos cote serveur.
            // On fige l'affichage et on empeche toute resynchronisation.
            terminalRef.current = true;
            if (!getStreamHasContent()) resetStream();
          }
        },
      });
      fetchConversations();
    } catch (err) {
      const aborted = err?.name === "AbortError";
      const interrupted =
        err?.isStreamInterrupted || err?.message === "STREAM_INTERRUPTED";
      if (terminalRef.current) {
        // Tour clos par un evenement terminal : la fermeture du flux est
        // normale, on ne signale rien et on ne resynchronise pas.
      } else if (aborted) {
        // Mode autonome : la génération continue côté serveur. On informe
        // l'utilisateur sans crier à l'erreur, puis on resynchronisera.
        setNotice(
          "Connexion fermée — la génération continue en tâche de fond."
        );
        fetchStatusTurns();
        await new Promise((r) => setTimeout(r, 700));
      } else if (interrupted) {
        // Le flux SSE a été coupé (proxy, mise en veille, réseau). Ce n'est
        // PAS un échec : le backend a déjà persisté ce qu'il a produit.
        // On NE supprime PAS le message de l'utilisateur (bug historique qui
        // faisait disparaitre toute la conversation jusqu'au rechargement).
        // On laisse un court instant au serveur, on resynchronise, et si rien
        // n'est encore arrivé on informe calmement.
        setNotice(
          "Connexion au flux interrompue — resynchronisation avec le serveur…"
        );
        // Polling regulier (2,5 s, plafonne a 10 min) : on interroge le statut
        // PUIS les messages, jusqu'a ce que le tour ne soit plus "en cours"
        // cote serveur. Une erreur reseau pendant le polling n'arrete rien :
        // on retente au prochain cycle.
        const POLL_MS = 2500;
        const POLL_MAX_MS = 10 * 60 * 1000;
        const pollStart = Date.now();
        let finished = false;
        let synced = false;
        let lastList = [];
        while (!finished && Date.now() - pollStart < POLL_MAX_MS) {
          await new Promise((r) => setTimeout(r, POLL_MS));
          try {
            const st = await api.get("/chat/status");
            const stillRunning = (st.data?.running || []).some(
              (t) => String(t.conversation_id) === String(convId)
            );
            synced = true;
            // Tant que le tour tourne encore cote serveur, la reponse assistant
            // n'est PAS persistee : recharger /messages renverrait une liste
            // sans elle et ferait "sauter" le message en cours d'affichage.
            // On ne resynchronise donc l'affichage QU'UNE FOIS le tour termine.
            if (!stillRunning) {
              const { data } = await api.get(`/conversations/${convId}/messages`);
              const list = Array.isArray(data) ? data : data?.messages || [];
              lastList = list;
              const hasUser = list.some((m) => m.role === "user");
              setMessages((prev) => {
                const cleaned = prev.filter(
                  (m) => !(m.id === optimisticUser.id && hasUser)
                );
                return reconcileMessages(cleaned, list.length ? list : cleaned);
              });
              finished = true;
            }
          } catch (_) {
            // Reseau encore coupe : on retente au prochain cycle.
          }
        }
        if (!synced) {
          setNotice("");
          setError(
            "Réseau instable — impossible de resynchroniser. Recharge la page pour revoir la conversation."
          );
        } else if (!finished) {
          // Le tour n'est pas termine dans la fenetre de polling : ce n'est PAS
          // une perte, la generation continue cote serveur. On informe sans
          // crier a l'erreur (lastList peut etre vide, c'est normal ici).
          setNotice(
            "La génération est toujours en cours côté serveur — la réponse apparaîtra à sa fin."
          );
        } else if (!lastList.length) {
          setNotice("");
          setError(
            "La connexion a été coupée avant tout enregistrement. Réessaie ton message."
          );
        } else {
          setNotice("");
        }
      } else {
        // Vraie erreur métier : message lisible, et on GARDE le message
        // utilisateur à l'écran (il a bien été envoyé).
        setError(formatApiError(err) || "Erreur inconnue");
      }
      // Le serveur conserve ce qui a déjà été généré : on resynchronise.
      if (!interrupted) {
        loadMessages(convId);
        fetchConversations();
      }
    } finally {
      abortRef.current = null;
      if (!getStreamHasContent()) resetStream();
      setSending(false);
      // La fin du flux local ne dit pas que le tour est fini : si la connexion
      // a ete coupee pendant que le serveur travaillait, `sending` retombe a
      // false alors que la generation continue. On force une lecture de
      // /chat/status pour que `turnRunning` prenne le relais sans attendre le
      // cycle de 8 s, et que l'affichage ne repasse pas par « Agent attend ».
      if (!terminalRef.current) fetchStatusTurns(true);
      textareaRef.current?.focus();
    }
  };

  // Dictee vocale : logique partagee avec le hub (hooks/useDictation).
  const { listening, transcribing, toggleDictation } = useDictation({
    onText: (chunk) =>
      setText((prev) => (prev ? `${prev.replace(/\s+$/, "")} ${chunk}` : chunk)),
    onError: setError,
  });

  const currentModel = () =>
    modelOverride || models.find((m) => m.id === provider)?.model || "";

  // Healthcheck a la demande : pastille de statut du couple (provider, modele).
  const [healthStatus, setHealthStatus] = useState(null); // {status,message,provider,model}
  const [healthChecking, setHealthChecking] = useState(false);

  const checkModelHealth = async () => {
    const mdl = currentModel();
    if (!provider || provider === "auto" || !mdl) return;
    setHealthChecking(true);
    try {
      const { data } = await api.post("/models/health", {
        provider,
        model: mdl,
      });
      setHealthStatus(data);
    } catch (e) {
      setHealthStatus({
        status: "unreachable",
        message: e?.response?.data?.detail || "verification impossible",
        provider,
        model: mdl,
      });
    } finally {
      setHealthChecking(false);
    }
  };

  // Un changement de provider/modele invalide la pastille affichee.
  useEffect(() => {
    setHealthStatus(null);
  }, [provider, modelOverride]);

  const isFavorite = favorites.some(
    (f) => f.provider === provider && f.model === (modelOverride || "")
  );

  const persistFavorites = (list) => {
    setFavorites(list);
    localStorage.setItem("forge_favorites", JSON.stringify(list));
  };

  const toggleFavorite = () => {
    const entry = {
      provider,
      model: modelOverride || "",
      label: currentModel() || provider,
    };
    const without = favorites.filter(
      (f) => !(f.provider === entry.provider && f.model === entry.model)
    );
    if (without.length !== favorites.length) {
      persistFavorites(without);
      return;
    }
    if (favorites.length >= MAX_FAVORITES) {
      setError(`Maximum ${MAX_FAVORITES} favoris. Retires-en un d'abord.`);
      return;
    }
    persistFavorites([...favorites, entry]);
  };

  // Les quatre reglages s'ecrivent dans la session DU PROJET courant.
  const applyFavorite = (fav) => {
    updateSession({ provider: fav.provider, model: fav.model || "" });
  };

  const handleProviderChange = (value) => {
    // Un modèle choisi pour un provider n'a aucun sens pour un autre.
    updateSession({ provider: value, model: "" });
  };

  const handleModelChange = (value) => {
    updateSession({ model: value });
  };

  const handleReasoningChange = (value) => {
    updateSession({ effort: value });
  };

  useEffect(() => {
    let alive = true;
    api
      .get("/agents")
      .then(({ data }) => {
        if (alive && Array.isArray(data?.agents)) setAgentNames(data.agents);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const handleAgentChange = (value) => {
    updateSession({ agent: value });
  };

  // Saisie multi-lignes : Entree insere un retour a la ligne (PAS d'envoi).
  // L'envoi se fait via le bouton, ou via la touche de commande + Entree.
  // Insere un emoji a la position du curseur dans la zone de saisie.
  const insertEmoji = (emoji) => {
    const el = textareaRef.current;
    if (!el) {
      setText((prev) => (prev ?? "") + emoji);
      return;
    }
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    setText((prev) => {
      const base = prev ?? "";
      return base.slice(0, start) + emoji + base.slice(end);
    });
    requestAnimationFrame(() => {
      const pos = start + emoji.length;
      el.focus();
      try {
        el.setSelectionRange(pos, pos);
      } catch (_) {
        // selection range non supportee : on ignore
      }
    });
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" && (e.getModifierState?.("Control") || e.getModifierState?.("Meta"))) {
      e.preventDefault();
      // Défère hors du handler clavier pour ne pas bloquer le thread (Violation keydown).
      queueMicrotask(() => sendMessage());
      return;
    }
    // Ctrl+E (ou Cmd+E) : ouvre/ferme le selecteur d'emojis.
    if ((e.ctrlKey || e.metaKey) && (e.key === "e" || e.key === "E")) {
      e.preventDefault();
      window.dispatchEvent(new CustomEvent("forge:toggle-emoji"));
    }
  };

  const runSecurityAudit = () => {
    if (sending) return;
    sendMessage(null, { text: SECURITY_AUDIT_PROMPT });
  };

  const [exportingAuditPdf, setExportingAuditPdf] = useState(false);
  const exportAuditPdf = async () => {
    if (exportingAuditPdf) return;
    setExportingAuditPdf(true);
    try {
      const { data } = await api.get("/audit/export-pdf", { responseType: "blob" });
      const url = URL.createObjectURL(data);
      const a = document.createElement("a");
      a.href = url;
      a.download = "AUDIT_SECURITE.pdf";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setExportingAuditPdf(false);
    }
  };

  const lastMsg = messages[messages.length - 1];
  const lastAssistantId = lastMsg && lastMsg.role === "assistant" ? lastMsg.id : null;
  const activeModel = models.find((m) => m.id === provider);
  const catalog = Array.isArray(activeModel?.models) ? activeModel.models : [];

  // Elements de header propres au chat, publies dans la coquille. L'objet est
  // memoise : sans cela le setState du contexte relancerait l'effet en boucle.
  const headerSlot = React.useMemo(
    () => ({
      sidebarCollapsed,
      onOpenSidebar: () => {
        if (window.innerWidth >= 1024) setSidebarCollapsed(false);
        else setSidebarOpen(true);
      },
      activeId,
      onCloseSession: () => navigate("/"),
      onAbortRequest: abortRequest,
      activeConv,
      projectUrls,
      onProjectUrlSaved: (project, url) =>
        setProjectUrls((prev) => ({ ...prev, [project]: url })),
      provider,
      autoChain,
      models,
      activeModel,
      modelOverride,
      runningTurns,
      statusTurns,
      onDismissAbsence: dismissStatusBanner,
      onOpenTickets: () => setTicketsOpen(true),
      agent,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      sidebarCollapsed,
      activeId,
      activeConv,
      projectUrls,
      provider,
      autoChain,
      models,
      activeModel,
      modelOverride,
      runningTurns,
      statusTurns,
      agent,
    ]
  );
  useChatHeaderSlot(headerSlot);

  // Seule une session refusee renvoie au login. L'attente n'est affichee que
  // tant que le serveur n'a jamais repondu : une revalidation en cours de
  // travail ne doit pas remplacer le fil par un indicateur de chargement.
  if (user === false) return <Navigate to="/login" replace />;
  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-main)]">
        <div className="typing-dots">
          <span></span>
          <span></span>
          <span></span>
        </div>
      </div>
    );
  }

  // Le chat n'est accessible qu'avec une session ouverte : sinon, retour au hub.
  if (!activeId && activeIdValidatedRef.current && !routeProject && !navRef.current?.project) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="h-full w-full flex flex-col bg-[var(--bg-main)] text-white overflow-hidden">
      {/* EN SOMMEIL : la barre laterale (components/chat/Sidebar.jsx) n'est plus
          rendue sur l'ecran projet. Le composant, son etat (sidebarOpen,
          sidebarCollapsed) et tous ses callbacks (newConversation, rename,
          delete...) restent en place et seront replaces ailleurs. */}


      <TicketsBoard open={ticketsOpen} onOpenChange={setTicketsOpen} />

      {githubOpen && (
        <GithubSaveDialog
          conversationId={activeId}
          onClose={() => setGithubOpen(false)}
        />
      )}

      {/* Superposition glisser-déposer */}      {dragging && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center backdrop-blur-sm pointer-events-none"
          style={{ background: "rgba(5,3,12,.82)" }}
          data-testid="drop-overlay"
        >
          <div
            className="flex flex-col items-center gap-3.5 rounded-[16px] border-2 border-dashed border-[#f800e3] px-12 py-8 text-center"
            style={{
              background: "rgba(20,21,71,.5)",
              boxShadow: "0 0 30px rgba(248,0,227,.2)",
            }}
          >
            <Paperclip className="w-[34px] h-[34px] text-[#f800e3]" strokeWidth={1.8} />
            <div className="font-qf-display text-[19px] font-semibold text-[#e8e6f5]">
              Déposez votre fichier
            </div>
            <div className="font-qf-mono text-[12px] font-medium text-[#9a97b8]">
              image, PDF, texte ou code — 16 Mo maximum
            </div>
          </div>
        </div>
      )}

      {/* EN SOMMEIL avec la barre laterale : son fond cliquable mobile. */}

      {/* Bandeau discret : mémoire de contexte (Fetcher) du projet actif */}
      {activeConv?.project && projectContext?.exists && (
        <div className="border-b border-white/5 bg-white/[0.02] px-3 sm:px-4 lg:px-8 py-1.5">
          <div className={`${wrapW} mx-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-mono text-gray-500`}>
            <button
              type="button"
              onClick={() => setContextOpen((o) => !o)}
              className="flex items-center gap-1.5 py-1.5 sm:py-0 text-[#9a97b8] hover:text-[#27d5f6] transition-colors bg-transparent border-0 p-0 touch-manipulation"
              title="Mémoire de contexte du projet (Fetcher)"
              data-testid="context-badge"
            >
              <Brain className="w-3 h-3" />
              <span>contexte</span>
              <span className="text-[#27d5f6]">{projectContext.count || 0}</span>
              <span className="text-gray-600">
                fait(s)
                {(projectContext.facts || []).length <
                  (projectContext.count || 0) &&
                  ` · ${(projectContext.facts || []).length} affichés`}
              </span>
            </button>
            {(projectContext.snapshot?.stack || []).length > 0 && (
              <span className="truncate max-w-full sm:max-w-[40%]">
                {projectContext.snapshot.stack.join(" · ")}
              </span>
            )}
            {projectContext.snapshot?.git?.last_commit && (
              <span className="truncate max-w-full sm:max-w-[35%] text-gray-600">
                ⎇ {projectContext.snapshot.git.branch || "?"} ·{" "}
                {projectContext.snapshot.git.last_commit}
              </span>
            )}
          </div>
          {/* Détail dépliable : les faits mémorisés, classés par priorité */}
          {contextOpen && (projectContext.facts || []).length > 0 && (
            <div className={`${wrapW} mx-auto mt-1.5 mb-1 border border-white/5 rounded-sm divide-y divide-white/5 max-h-[40vh] overflow-y-auto`}>
              {(Array.isArray(projectContext.facts) ? projectContext.facts : []).map((f, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2 px-2 py-2 sm:py-1 text-[10px] font-mono"
                >
                  <span
                    className={
                      "flex-shrink-0 px-1 rounded-sm " +
                      (f.priority >= 4
                        ? "text-[var(--qf-magenta)]"
                        : f.priority === 3
                        ? "text-[#f800e3]"
                        : f.priority === 2
                        ? "text-[#27d5f6]"
                        : "text-[#7a77a0]")
                    }
                    title={`priorité ${f.priority}`}
                  >
                    [{f.kind}]
                  </span>
                  <span className="text-gray-400 break-words">{f.text}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Rangee : conversation a gauche, panneau du projet a droite. */}
      <div className="flex flex-1 min-h-0 min-w-0">

      {/* Main */}
      <main
        className={`qf-projet flex flex-col min-w-0 ${
          panelOpen ? (panelFull ? "hidden" : "flex-[0_0_42%]") : "flex-1"
        }`}
      >

        {/* Messages */}
        {activeId && (
        <div className="relative flex-1 min-h-0 flex flex-col">
        {/* Les elements de l'ancienne barre de session sont en sommeil. Le
            bouton Apercu flotte en haut a droite de la zone de conversation,
            precede du bouton rond « i » (informations projet, sans contenu). */}
        {activeConv?.project && (
          <div className="qf-glass absolute top-[14px] right-5 z-20 flex items-center gap-2">
            <button
              type="button"
              aria-label="Informations sur le projet"
              title="Informations sur le projet"
              data-testid="project-info-btn"
              className="qf-round-btn bg-[rgba(10,23,71,.85)]"
            >
              <Info className="h-4 w-4" />
            </button>
            {/* EN SOMMEIL : components/PreviewButton.jsx (pastille de phase,
                demarrage/arret, journaux, edition d'URL). Tout l'etat du
                serveur vit desormais dans le panneau du projet. Le fichier
                reste en place. */}
            <button
              type="button"
              onClick={() => setPanelOpen((o) => !o)}
              aria-pressed={panelOpen}
              aria-label="Aperçu du projet"
              title="Aperçu du projet"
              data-testid="preview-btn"
              className={`qf-round-btn bg-[rgba(10,23,71,.85)] ${panelOpen ? "is-on" : ""}`}
            >
              <Eye className="h-4 w-4" />
            </button>
          </div>
        )}
        <div ref={messagesContainerRef} onScroll={handleMessagesScroll} className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 sm:px-4 lg:px-8 py-4 sm:py-6">
          <div className={`${wrapW} mx-auto`} data-testid="messages-container">
            {/* EN SOMMEIL : MessagesSkeleton (blocs clignotants), remplace par
                l'ecran de chargement du projet. Le fichier reste en place. */}
            {activeId && messages.length === 0 && loadingMsgs && (
              <ProjectLoading />
            )}
            {activeId && messages.length === 0 && !loadingMsgs && (
              <EmptyChat />
            )}
            {hasMore && messages.length > 0 && (
              <div className="flex justify-center pb-4">
                <button
                  type="button"
                  onClick={loadOlderMessages}
                  disabled={loadingOlder}
                  className="text-[12px] text-[#9a97b8] hover:text-white border border-[#2a2f6e] hover:border-[#3b41a0] rounded-[9px] px-3 py-1.5 transition-colors disabled:opacity-50"
                  data-testid="load-older-btn"
                >
                  {loadingOlder ? "chargement…" : "↑ messages plus anciens"}
                </button>
              </div>
            )}
            {messages.map((m) =>
              m.id === lastAssistantId ? (
                <LiveMessage
                  key={STREAMING_SLOT_KEY}
                  message={m}
                  provider={provider}
                  model={modelOverride || activeModel?.model}
                  project={activeConv?.project}
                  onRegenerate={regenerate}
                  onReplay={(msg) => sendMessage(null, { text: msg.content })}
                  onFeedback={submitFeedback}
                  onDelete={deleteMessage}
                  regenerating={regenerating}
                  onRollbackStep={handleRollbackStep}
                />
              ) : (
                <ChatMessage
                  key={m.id === lastAssistantId ? STREAMING_SLOT_KEY : m.id}
                  message={m}
                  isLast={m.id === lastAssistantId}
                  onRegenerate={regenerate}
                  onReplay={(msg) => sendMessage(null, { text: msg.content })}
                  onFeedback={submitFeedback}
                  onDelete={deleteMessage}
                  regenerating={regenerating}
                  project={activeConv?.project}
                  onRollbackStep={handleRollbackStep}
                />
              )
            )}
            {lastAssistantId && !sending && (
              <div className="qf-act mt-4 mb-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={runSecurityAudit}
                  className="qf-action-btn"
                  data-testid="security-audit-btn"
                  title="Lancer un audit de sécurité du workspace"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Audit de sécurité
                </button>
                <button
                  type="button"
                  onClick={exportAuditPdf}
                  disabled={exportingAuditPdf}
                  className="qf-action-btn"
                  data-testid="export-audit-pdf-btn"
                  title="Télécharger le rapport d'audit de sécurité au format PDF"
                >
                  {exportingAuditPdf ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileDown className="w-4 h-4" />
                  )}
                  Télécharger le rapport PDF
                </button>
              </div>
            )}
            {sending && !lastAssistantId && (
              <LiveMessage
                key={STREAMING_SLOT_KEY}
                provider={provider}
                model={modelOverride || activeModel?.model}
                project={activeConv?.project}
                onRegenerate={regenerate}
                onReplay={(msg) => sendMessage(null, { text: msg.content })}
                onFeedback={submitFeedback}
                onDelete={deleteMessage}
                regenerating={regenerating}
                onRollbackStep={handleRollbackStep}
              />
            )}
            {sending && !streamingHasContent && (
              <div className="mb-6 flex items-center gap-3">
                <RobotHead />
                <div className="flex items-center gap-3">
                  <svg
                    className="qf-spin"
                    width="22"
                    height="22"
                    viewBox="0 0 48 48"
                    aria-hidden="true"
                    style={{ filter: "drop-shadow(0 0 10px rgba(248,0,227,.55))" }}
                  >
                    <circle cx="24" cy="24" r="20" fill="none" stroke="#1d2160" strokeWidth="4" />
                    <circle cx="24" cy="24" r="20" fill="none" stroke="#f800e3" strokeWidth="4"
                      strokeLinecap="round" strokeDasharray="40 86" />
                    <circle cx="24" cy="24" r="20" fill="none" stroke="#27d5f6" strokeWidth="4"
                      strokeLinecap="round" strokeDasharray="18 108" strokeDashoffset="-54" />
                  </svg>
                  <button
                    type="button"
                    onClick={abortRequest}
                    className="rounded-[9px] border border-[#2a2f6e] px-3 py-1 text-[12px] text-[#9aa0d0] transition-colors hover:border-[#3b41a0] hover:text-white"
                    data-testid="stop-generation-btn"
                  >
                    Annuler
                  </button>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>
        </div>
        )}

        {/* Notice banner (mode autonome) */}
        {notice && (
          <div className="px-3 sm:px-4 lg:px-8 pb-2 flex-shrink-0">
            <div
              className={`${wrapW} mx-auto border-2 border-sky-400 bg-sky-400/10 text-sky-200 p-3 text-sm font-mono flex items-center justify-between`}
              data-testid="chat-notice"
            >
              <span>{notice}</span>
              <button onClick={() => setNotice("")} className="ml-2">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Error banner */}
        {error && (
          <div className="px-3 sm:px-4 lg:px-8 pb-2 flex-shrink-0">
            <div
              className={`${wrapW} mx-auto border-2 border-[var(--qf-red)] bg-[var(--qf-red)]/10 text-[var(--qf-magenta)] p-3 text-sm font-mono flex items-center justify-between`}
              data-testid="chat-error"
            >
              <span>{error}</span>
              <button onClick={() => setError("")} className="ml-2">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Input dock */}
        <div className="px-3 sm:px-4 lg:px-8 pt-2 sm:pt-1 safe-bottom sm:pb-[max(0.375rem,env(safe-area-inset-bottom))] flex-shrink-0">
          <div className={`${wrapW} mx-auto relative`}>
            {favorites.length > 0 && (
              <div
                className="mb-2 flex gap-1.5 overflow-x-auto pb-1"
                data-testid="favorites-bar"
              >
                <span className="text-[11px] text-[#7a77a0] flex items-center flex-shrink-0 pr-1">
                  favoris
                </span>
                {favorites.map((fav) => {
                  const active =
                    fav.provider === provider && fav.model === (modelOverride || "");
                  return (
                    <button
                      key={`${fav.provider}:${fav.model}`}
                      type="button"
                      onClick={() => applyFavorite(fav)}
                      className={`flex-shrink-0 text-[11px] font-mono px-2 py-1 border rounded-[9px] transition-colors ${
                        active
                          ? "border-[#f800e3] text-[#e8e6f5] bg-[rgba(248,0,227,.14)] shadow-[0_0_10px_rgba(248,0,227,.25)]"
                          : "border-[#2a2f6e] text-[#9a97b8] bg-[rgba(5,3,12,.6)] hover:border-[#3b41a0] hover:text-white"
                      }`}
                      title={`${fav.provider} · ${fav.label}`}
                      data-testid={`favorite-chip-${fav.provider}-${fav.model || "default"}`}
                    >
                      {fav.label}
                    </button>
                  );
                })}
              </div>
            )}
            {attachments.length > 0 && (
              <div
                className="mb-3 flex gap-2 overflow-x-auto pb-1"
                data-testid="attachment-list"
              >
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center gap-2.5 rounded-[11px] border border-[#2a2f6e] py-[7px] pl-[7px] pr-2.5 flex-shrink-0"
                    style={{ background: "rgba(20,21,71,.6)" }}
                  >
                    {att.preview ? (
                      <img
                        src={att.preview}
                        alt=""
                        className="w-[38px] h-[38px] rounded-[8px] object-cover flex-shrink-0"
                      />
                    ) : (
                      <div
                        className="w-[38px] h-[38px] flex flex-shrink-0 items-center justify-center rounded-[8px] border border-[#2a2f6e]"
                        style={{ background: "rgba(39,213,246,.08)" }}
                      >
                        <FileText className="w-[17px] h-[17px] text-[#27d5f6]" strokeWidth={1.8} />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div
                        className="font-qf-mono text-[12px] font-medium text-[#e8e6f5] max-w-[160px] truncate"
                        data-testid="attachment-name"
                      >
                        {att.file.name}
                      </div>
                      <div className="font-qf-mono text-[11px] font-medium text-[#7a77a0]">
                        {att.file.size < 1024
                          ? `${att.file.size} o`
                          : `${(att.file.size / 1024).toFixed(1)} Ko`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeAttachment(att.id)}
                      className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-[7px] border border-[#2a2f6e] bg-transparent text-[#9a97b8] transition-colors hover:border-[#3b41a0] hover:text-white"
                      data-testid="clear-image-btn"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                {attachments.length > 1 && (
                  <button
                    type="button"
                    onClick={clearAttachments}
                    className="flex-shrink-0 text-[12px] text-[#9a97b8] hover:text-[var(--qf-magenta)] border border-[#2a2f6e] hover:border-[var(--qf-magenta)] rounded-[9px] px-2"
                    data-testid="clear-all-attachments-btn"
                  >
                    tout retirer
                  </button>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={scrollToBottom}
              aria-label="Faire défiler vers le bas"
              className={`scroll-bottom-btn ${showScrollBottom ? "is-visible" : ""}`}
              data-testid="scroll-to-bottom-btn"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 5v14" />
                <path d="M19 12l-7 7-7-7" />
              </svg>
            </button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                // Défère hors du handler submit pour ne pas bloquer le thread (Violation submit).
                queueMicrotask(() => sendMessage());
              }}
              className="qf-dock"
              data-testid="chat-input-form"
            >
              <input
                type="file"
                multiple
                ref={fileInputRef}
                onChange={onPickFile}
                className="hidden"
                id="chat-file"
                name="chat-file"
                data-testid="image-file-input"
              />
              {/* Bandeau de statut discret */}
              <div className="chat-status-bar" data-testid="chat-status-bar">
                <span
                  className={`chat-status-dot ${busy ? "is-busy" : ""}`}
                  data-testid="chat-status-dot"
                />
                <span className="chat-status-text" data-testid="chat-status-text">
                  {busy ? "Agent en cours..." : "Agent attend..."}
                </span>
              </div>
              <label htmlFor="chat-message" className="sr-only">
                Message
              </label>
              <textarea
                ref={textareaRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={onKeyDown}
                rows={2}
                placeholder="En attente de votre prochain message…"
                className="qf-dock-textarea"
                id="chat-message"
                name="message"
                data-testid="chat-text-input"
              />
              {/* EmojiPicker sans bouton : popover piloté par Ctrl+E (Cmd+E). */}
              <EmojiPicker onPick={insertEmoji} disabled={sending} triggerless />
              {/* Rangée unique de commandes : + · micro · fournisseur · modèle ·
                  agent · effort · envoi. VoicePicker est dans le menu « + ».
                  EN SOMMEIL ici : EmojiPicker, favoris (étoile), sonde (onde). */}
              <div className="qf-dock-row">
                <div
                  className="relative flex-shrink-0"
                  ref={plusWrapRef}
                  onKeyDown={onPlusKeyDown}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setPlusOpen((v) => {
                        if (v) setModelsSub(null);
                        return !v;
                      })
                    }
                    className={`qf-icon-btn ${plusOpen ? "is-on" : ""}`}
                    title="Outils : fichier, GitHub, fork"
                    aria-label="Outils : fichier, GitHub, fork"
                    aria-expanded={plusOpen}
                    data-testid="plus-menu-btn"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  {plusOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-30"
                        role="button"
                        tabIndex={-1}
                        aria-label="Fermer le menu"
                        onClick={() => {
                          setPlusOpen(false);
                          setModelsSub(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Escape" || e.key === "Enter") {
                            setPlusOpen(false);
                            setModelsSub(null);
                          }
                        }}
                        data-testid="plus-menu-backdrop"
                      />
                      <div className="qf-menu" role="menu" aria-label="Outils" data-testid="plus-menu">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setPlusOpen(false);
                            fileInputRef.current?.click();
                          }}
                          className="qf-menu-item"
                          data-testid="menu-attach-file"
                        >
                          <Paperclip style={{ color: "#27d5f6" }} />
                          Joindre un fichier ou une ressource
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setPlusOpen(false);
                            setGithubOpen(true);
                          }}
                          className="qf-menu-item"
                          data-testid="menu-save-github"
                        >
                          <Github style={{ color: "#b9b6d6" }} />
                          Enregistrer sur GitHub
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={forkConversation}
                          disabled={!activeId || forking}
                          className="qf-menu-item"
                          data-testid="menu-fork-chat"
                        >
                          {forking ? (
                            <Loader2 className="animate-spin" style={{ color: "#2ee87a" }} />
                          ) : (
                            <GitFork style={{ color: "#2ee87a" }} />
                          )}
                          Forker ce chat
                        </button>
                        {/* Entree « Modeles » : ouvre a droite la liste des
                            providers, puis a droite de celle-ci la liste des
                            modeles du provider choisi. Memes handlers que les
                            selecteurs du dock -> toute selection faite ici se
                            reflete a l'identique dans provider-select /
                            model-select, et reciproquement. */}
                        {/* Pas de `relative` ici : les sous-menus s'ancrent sur
                            le menu « + », pas sur cette rangee. */}
                        <div>
                          <button
                            type="button"
                            role="menuitem"
                            aria-haspopup="menu"
                            aria-expanded={modelsSub !== null}
                            onClick={() =>
                              setModelsSub((s) => (s === null ? "" : null))
                            }
                            className="qf-menu-item"
                            data-testid="menu-models"
                          >
                            <Cpu style={{ color: "#27d5f6" }} />
                            Modèles
                          </button>
                          {modelsSub !== null && (
                            <div
                              className="qf-menu qf-menu--scroll qf-menu--sub"
                              role="menu"
                              aria-label="Fournisseurs"
                              data-testid="menu-models-providers"
                            >
                              <button
                                type="button"
                                role="menuitemradio"
                                aria-checked={provider === "auto"}
                                onClick={() => {
                                  handleProviderChange("auto");
                                  setModelsSub("auto");
                                }}
                                className={`qf-menu-item qf-menu-item--opt ${
                                  provider === "auto" ? "is-active" : ""
                                }`}
                                data-testid="menu-models-provider-auto"
                              >
                                Auto
                              </button>
                              {models.map((m) => (
                                <button
                                  key={m.id}
                                  type="button"
                                  role="menuitemradio"
                                  aria-checked={provider === m.id}
                                  onClick={() => {
                                    handleProviderChange(m.id);
                                    setModelsSub(m.id);
                                  }}
                                  className={`qf-menu-item qf-menu-item--opt ${
                                    provider === m.id ? "is-active" : ""
                                  }`}
                                  data-testid={`menu-models-provider-${m.id}`}
                                >
                                  {m.label}
                                  {m.available === false ? " (non configuré)" : ""}
                                </button>
                              ))}
                            </div>
                          )}
                          {/* Troisieme niveau : modeles du provider deplie. */}
                          {modelsSub &&
                            (() => {
                              const prov = models.find((m) => m.id === modelsSub);
                              const list = Array.isArray(prov?.models)
                                ? prov.models
                                : [];
                              if (!list.length) return null;
                              return (
                                <div
                                  className="qf-menu qf-menu--scroll qf-menu--sub qf-menu--sub2"
                                  role="menu"
                                  aria-label="Modèles"
                                  data-testid="menu-models-list"
                                >
                                  <button
                                    type="button"
                                    role="menuitemradio"
                                    aria-checked={!modelOverride}
                                    onClick={() => handleModelChange("")}
                                    className={`qf-menu-item qf-menu-item--opt ${
                                      !modelOverride ? "is-active" : ""
                                    }`}
                                    data-testid="menu-models-default"
                                  >
                                    défaut ({prov?.model})
                                  </button>
                                  {list.map((mdl) => (
                                    <button
                                      key={mdl}
                                      type="button"
                                      role="menuitemradio"
                                      aria-checked={modelOverride === mdl}
                                      onClick={() => handleModelChange(mdl)}
                                      className={`qf-menu-item qf-menu-item--opt ${
                                        modelOverride === mdl ? "is-active" : ""
                                      }`}
                                      data-testid={`menu-models-model-${mdl}`}
                                    >
                                      {mdl}
                                    </button>
                                  ))}
                                </div>
                              );
                            })()}
                        </div>
                        {/* Quatrieme entree : VoicePicker reutilise tel quel.
                            Son propre bouton sert d'icone ; la rangee entiere
                            le declenche. Son menu est repositionne en CSS a
                            droite du menu « + » pour ne pas le recouvrir. */}
                        <div
                          className="qf-menu-item qf-menu-voice"
                          role="menuitem"
                          tabIndex={0}
                          onClick={(e) => {
                            // Tout clic a l'interieur du VoicePicker (son bouton,
                            // son menu) lui appartient : on ne relaie rien.
                            if (e.target.closest(".qf-voice-mount")) return;
                            voiceRowRef.current
                              ?.querySelector('[data-testid="voice-picker-btn"]')
                              ?.click();
                          }}
                          onKeyDown={(e) => {
                            if (e.key !== "Enter" && e.key !== " ") return;
                            e.preventDefault();
                            voiceRowRef.current
                              ?.querySelector('[data-testid="voice-picker-btn"]')
                              ?.click();
                          }}
                          ref={voiceRowRef}
                          data-testid="menu-voice-picker"
                        >
                          <span className="qf-voice-mount">
                            <VoicePicker />
                          </span>
                          <span>Voix de lecture</span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={toggleDictation}
                  disabled={transcribing}
                  className={`qf-icon-btn ${listening ? "is-rec animate-pulse" : ""}`}
                  title={listening ? "Arrêter la dictée" : "Dicter le message à la voix"}
                  aria-label="Dictée vocale"
                  data-testid="dictate-btn"
                >
                  {transcribing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : listening ? (
                    <MicOff className="w-4 h-4" />
                  ) : (
                    <Mic className="w-4 h-4" />
                  )}
                </button>
                <QfSelect
                  id="chat-provider"
                  value={provider}
                  onChange={handleProviderChange}
                  testid="provider-select"
                  ariaLabel="Fournisseur"
                  title="Choisir le fournisseur d'IA"
                  options={[
                    // Aucune selection n'est devinee a la place de
                    // l'utilisateur : tant qu'il n'a pas choisi, l'entree
                    // vide le dit explicitement.
                    ...(provider ? [] : [{ v: "", label: "Aucun fournisseur choisi" }]),
                    { v: "auto", label: "Auto" },
                    ...models.map((m) => ({
                      v: m.id,
                      label: `${m.label}${m.available === false ? " (non configuré)" : ""}`,
                    })),
                  ]}
                />
                {catalog.length > 0 && (
                  <QfSelect
                    id="chat-model"
                    value={modelOverride}
                    onChange={handleModelChange}
                    testid="model-select"
                    ariaLabel="Modèle"
                    title="Choisir un modèle précis chez ce fournisseur"
                    pillClass="qf-pill qf-pill--model"
                    menuClass="qf-menu--scroll"
                    options={[
                      { v: "", label: `défaut (${activeModel?.model})` },
                      ...catalog.map((m) => ({ v: m, label: m })),
                    ]}
                  >
                    <button
                      type="button"
                      onClick={() => loadModels(true)}
                      disabled={refreshingModels}
                      title="Recharger la liste des modèles depuis le fournisseur"
                      aria-label="Recharger la liste des modèles"
                      data-testid="model-catalog-refresh"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${refreshingModels ? "animate-spin" : ""}`}
                      />
                    </button>
                  </QfSelect>
                )}
                <QfSelect
                  id="chat-agent"
                  value={agent}
                  onChange={handleAgentChange}
                  testid="agent-select"
                  ariaLabel="Agent"
                  title="Profil d'agent (règles injectées au system prompt)"
                  options={AGENT_OPTIONS}
                />
                <span
                  className="qf-effort"
                  role="group"
                  aria-label="Effort de réflexion"
                  title="Effort de réflexion (modèles compatibles uniquement)"
                >
                  {[
                    { v: "auto", label: "A", full: "Automatique" },
                    { v: "low", label: "L", full: "Faible" },
                    { v: "medium", label: "M", full: "Moyen" },
                    { v: "high", label: "H", full: "Élevé" },
                  ].map((opt) => (
                    <button
                      key={opt.v}
                      type="button"
                      onClick={() => handleReasoningChange(opt.v)}
                      aria-pressed={reasoningEffort === opt.v}
                      title={opt.full}
                      data-testid={`reasoning-${opt.v}`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </span>
                <span className="flex-1" />
                {sending ? (
                  <button
                    type="button"
                    onClick={abortRequest}
                    className="qf-send qf-send--stop"
                    title="Arrêter la génération"
                    aria-label="Arrêter la génération"
                    data-testid="stop-message-btn"
                  >
                    <Square className="w-4 h-4 fill-current" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!text.trim() && !attachments.length}
                    className="qf-send"
                    title="Envoyer"
                    aria-label="Envoyer"
                    data-testid="send-message-btn"
                  >
                    <svg
                      width="17"
                      height="17"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.6"
                      aria-hidden="true"
                    >
                      <path d="M12 19V5M5 12l7-7 7 7" />
                    </svg>
                  </button>
                )}
              </div>
            </form>
            <div className="hidden sm:block text-center text-[10px] uppercase tracking-[0.3em] text-gray-600 mt-1 font-mono">
              quentin_unchained_zerodollar_forge // raw output, verify before trusting
            </div>
          </div>
        </div>
      </main>

      {panelOpen && activeConv?.project && (
        <ProjectPanel
          project={activeConv.project}
          previewUrl={
            projectUrls[activeConv.project] ?? activeConv.preview_url ?? ""
          }
          full={panelFull}
          onToggleFull={() => setPanelFull((f) => !f)}
          onClose={() => {
            setPanelOpen(false);
            setPanelFull(false);
          }}
        />
      )}
      </div>
    </div>
  );
}
