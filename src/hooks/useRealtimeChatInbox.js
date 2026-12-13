import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import { io } from "socket.io-client";
import toast from "react-hot-toast";
import { getAuthToken } from "../services/apiClient";
import { useUser } from "../features/authentication/useUser";

const SOCKET_URL = import.meta.env.VITE_API_URL || window.location.origin;

export function useRealtimeChatInbox() {
  const queryClient = useQueryClient();
  const { hasPermission } = useUser();
  const canAccessInbox = hasPermission("nav:inbox");
  const location = useLocation();
  const pathname = location.pathname;

  useEffect(() => {
    if (!canAccessInbox) return undefined;
    const token = getAuthToken();
    if (!token) return undefined;

    const socket = io(`${SOCKET_URL}/chat`, {
      auth: (cb) => cb({ token: getAuthToken() }),
      transports: ["websocket", "polling"],
      reconnectionAttempts: 5,
    });

    const invalidateChatQueries = (conversationId) => {
      queryClient.invalidateQueries({ queryKey: ["staff-chat-unread"] });
      queryClient.invalidateQueries({ queryKey: ["staff-chat-conversations"] });
      if (conversationId) {
        queryClient.invalidateQueries({
          queryKey: ["staff-chat-detail", Number(conversationId)],
        });
      }
    };

    const handleChatMessage = (payload) => {
      invalidateChatQueries(payload?.conversationId);
      if (
        payload?.message?.senderType === "GUEST" &&
        !pathname.startsWith("/inbox")
      ) {
        toast(`New guest message from ${payload.message.senderName}`, {
          icon: "💬",
        });
      }
    };

    const handleConvUpdated = (payload) => {
      invalidateChatQueries(payload?.conversation?.id);
    };

    const handleRead = (payload) => {
      invalidateChatQueries(payload?.conversationId);
    };

    socket.on("chat:message", handleChatMessage);
    socket.on("chat:conversation-updated", handleConvUpdated);
    socket.on("chat:read", handleRead);

    return () => {
      socket.off("chat:message", handleChatMessage);
      socket.off("chat:conversation-updated", handleConvUpdated);
      socket.off("chat:read", handleRead);
      socket.disconnect();
    };
  }, [canAccessInbox, queryClient, pathname]);
}
