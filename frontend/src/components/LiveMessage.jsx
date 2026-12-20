import React from "react";
import ChatMessage from "@/components/ChatMessage";
import { useStreamingMessage } from "@/hooks/useStreamingMessage";

// Message en cours de generation, rendu comme un <ChatMessage/> a part entiere.
//
// Role (Etape 2, suppression de la micro-bascule au done, cause C1) :
//   - unique abonne au store de streaming (via useStreamingMessage) : la page
//     Chat() ne se re-rend pas a chaque token, seul ce composant le fait ;
//   - rend le MEME composant <ChatMessage/> que les messages persistes, avec
//     exactement la meme forme de props. Place au meme emplacement de liste et
//     porteur de la cle stable STREAMING_SLOT_KEY, le slot reste homogene avant
//     et apres la cloture : React reconcilie au lieu de remonter.
//
// Ce composant ne touche ni au flux SSE ni a la persistance.
export default function LiveMessage({
  message: persistedMessage,
  provider,
  model,
  project,
  onRegenerate,
  onReplay,
  onFeedback,
  onDelete,
  regenerating,
  onRollbackStep,
}) {
  const streamingMessage = useStreamingMessage({ provider, model });
  // Tant que le flux produit du contenu, l'affichage suit le store de
  // streaming, PAS le document "running" (encore vide) que le poll /messages
  // peut deja avoir insere en base. Sans cela, a chaque poll (8 s) le texte en
  // cours de generation "sautait" : le LiveMessage basculait du store vers le
  // document persiste encore vide.
  const hasStreamContent =
    Array.isArray(streamingMessage?.blocks) && streamingMessage.blocks.length > 0;
  const message = hasStreamContent
    ? streamingMessage
    : persistedMessage || streamingMessage;

  return (
    <ChatMessage
      message={message}
      isLast
      onRegenerate={onRegenerate}
      onReplay={onReplay}
      onFeedback={onFeedback}
      onDelete={onDelete}
      regenerating={regenerating}
      project={project}
      onRollbackStep={onRollbackStep}
    />
  );
}
