import { apiFetch } from "./apiClient";

export async function queryAiCopilot(prompt) {
  return apiFetch("/api/ai/copilot/query", {
    method: "POST",
    body: { prompt },
  });
}

export async function suggestAiChatDraft(conversationId) {
  return apiFetch("/api/ai/chat/draft", {
    method: "POST",
    body: { conversationId },
  });
}
