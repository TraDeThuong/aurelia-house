import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { io } from "socket.io-client";
import styled from "styled-components";
import { format } from "date-fns";
import {
  HiOutlineChatBubbleLeftRight,
  HiOutlinePaperAirplane,
  HiOutlineXMark,
} from "react-icons/hi2";
import {
  createOrResumeGuestChat,
  getGuestChatCurrent,
  getGuestChatSessionToken,
  markGuestChatReadRest,
  sendGuestChatMessageRest,
  setGuestChatSessionToken,
} from "../../services/apiChat";

const SOCKET_URL = import.meta.env.VITE_API_URL || window.location.origin;

const WidgetRoot = styled.div`
  position: fixed;
  right: 2.4rem;
  bottom: 2.4rem;
  z-index: 90;
`;

const Launcher = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 1rem;
  padding: 1.2rem 1.8rem;
  border-radius: 999px;
  border: 1px solid var(--color-brand-500);
  background: linear-gradient(135deg, #30271f 0%, #4b3c2f 100%);
  color: #faf7f2;
  font-size: 1.4rem;
  font-weight: 600;
  box-shadow: var(--shadow-lg);

  & svg {
    width: 2.2rem;
    height: 2.2rem;
    color: #dfc7a9;
  }
`;

const UnreadPill = styled.span`
  min-width: 2.1rem;
  height: 2.1rem;
  padding: 0 0.6rem;
  border-radius: 999px;
  background-color: var(--color-red-700);
  color: #ffffff;
  font-size: 1.15rem;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
`;

const Panel = styled.section`
  width: min(39rem, calc(100vw - 3.2rem));
  height: 54rem;
  max-height: calc(100vh - 4.8rem);
  background-color: var(--color-grey-0);
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-lg);
  box-shadow: var(--shadow-lg);
  display: flex;
  flex-direction: column;
  overflow: hidden;
`;

const PanelHeader = styled.header`
  background: linear-gradient(135deg, #30271f 0%, #4a3b2e 100%);
  color: #faf7f2;
  padding: 1.4rem 1.8rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
`;

const HeaderTitle = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.2rem;

  & strong {
    font-family: var(--font-display);
    font-size: 2rem;
    font-weight: 600;
  }

  & span {
    font-size: 1.15rem;
    color: #dfc7a9;
  }
`;

const CloseBtn = styled.button`
  background: transparent;
  border: none;
  color: #e7dccb;
  padding: 0.4rem;
  border-radius: var(--border-radius-sm);

  & svg {
    width: 2.2rem;
    height: 2.2rem;
  }
`;

const SetupForm = styled.form`
  padding: 2rem;
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
  flex: 1;
  overflow-y: auto;

  & p {
    font-size: 1.35rem;
    color: var(--color-grey-600);
    line-height: 1.5;
  }

  & label {
    font-size: 1.2rem;
    font-weight: 600;
    color: var(--color-grey-600);
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }

  & input {
    padding: 0.9rem 1.1rem;
    border: 1px solid var(--color-grey-300);
    border-radius: var(--border-radius-sm);
    background-color: var(--color-grey-0);
    color: var(--color-grey-800);
    font-size: 1.35rem;
  }
`;

const StartBtn = styled.button`
  margin-top: 0.6rem;
  padding: 1.1rem 1.6rem;
  border-radius: var(--border-radius-sm);
  border: none;
  background-color: var(--color-brand-600);
  color: #faf7f2;
  font-size: 1.4rem;
  font-weight: 600;

  &:hover {
    background-color: var(--color-brand-700);
  }
`;

const MessagesBody = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 1.6rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  background-color: var(--color-grey-50);
`;

const BubbleWrap = styled.div`
  display: flex;
  flex-direction: column;
  align-items: ${(props) =>
    props.$sender === "GUEST"
      ? "flex-end"
      : props.$sender === "SYSTEM"
        ? "center"
        : "flex-start"};
`;

const Bubble = styled.div`
  max-width: ${(props) => (props.$sender === "SYSTEM" ? "92%" : "82%")};
  padding: ${(props) =>
    props.$sender === "SYSTEM" ? "0.6rem 1.1rem" : "0.95rem 1.3rem"};
  border-radius: var(--border-radius-md);
  font-size: ${(props) => (props.$sender === "SYSTEM" ? "1.2rem" : "1.35rem")};
  line-height: 1.45;
  white-space: pre-wrap;
  background-color: ${(props) =>
    props.$sender === "GUEST"
      ? "var(--color-brand-600)"
      : props.$sender === "SYSTEM"
        ? "var(--color-grey-100)"
        : "var(--color-grey-0)"};
  color: ${(props) =>
    props.$sender === "GUEST" ? "#faf7f2" : "var(--color-grey-800)"};
  border: ${(props) =>
    props.$sender === "STAFF" || props.$sender === "AI"
      ? "1px solid var(--color-grey-200)"
      : "none"};
  text-align: ${(props) => (props.$sender === "SYSTEM" ? "center" : "left")};
`;

const BubbleMeta = styled.span`
  margin-top: 0.3rem;
  font-size: 1.1rem;
  color: var(--color-grey-400);
`;

const TypingNotice = styled.div`
  font-size: 1.2rem;
  color: var(--color-grey-500);
  font-style: italic;
  padding: 0 1.6rem 0.6rem;
  background-color: var(--color-grey-50);
`;

const Composer = styled.form`
  display: flex;
  gap: 0.8rem;
  padding: 1.2rem 1.4rem;
  border-top: 1px solid var(--color-grey-200);
  background-color: var(--color-grey-0);

  & input {
    flex: 1;
    padding: 0.9rem 1.2rem;
    border: 1px solid var(--color-grey-300);
    border-radius: var(--border-radius-sm);
    background-color: var(--color-grey-50);
    color: var(--color-grey-800);
    font-size: 1.35rem;
  }

  & button {
    padding: 0.9rem 1.3rem;
    border: none;
    border-radius: var(--border-radius-sm);
    background-color: var(--color-brand-600);
    color: #faf7f2;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  & svg {
    width: 1.8rem;
    height: 1.8rem;
  }
`;

export default function GuestChatWidget() {
  const { bookingCode: routeBookingCode } = useParams();
  const [searchParams] = useSearchParams();
  const lookupToken = searchParams.get("token") || "";
  const lookupEmail = searchParams.get("email") || "";

  const [isOpen, setIsOpen] = useState(false);
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState(lookupEmail);
  const [bookingCode, setBookingCode] = useState(routeBookingCode || "");
  const [draft, setDraft] = useState("");
  const [isStarting, setIsStarting] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [staffTyping, setStaffTyping] = useState(false);

  const socketRef = useRef(null);
  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const isOpenRef = useRef(isOpen);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (routeBookingCode) setBookingCode(routeBookingCode);
    if (lookupEmail) setGuestEmail(lookupEmail);
  }, [routeBookingCode, lookupEmail]);

  useEffect(() => {
    const existingToken = getGuestChatSessionToken();
    if (!existingToken) return;

    let cancelled = false;
    getGuestChatCurrent(existingToken)
      .then((data) => {
        if (cancelled || !data?.conversation) return;
        setConversation(data.conversation);
        setMessages(data.messages || []);
      })
      .catch(() => {
        setGuestChatSessionToken(null);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const sessionToken = conversation?.guestSessionToken;

  useEffect(() => {
    if (!sessionToken) return undefined;

    const socket = io(`${SOCKET_URL}/chat`, {
      auth: { guestSessionToken: sessionToken },
      transports: ["websocket", "polling"],
      reconnectionAttempts: 5,
    });
    socketRef.current = socket;

    const handleMessage = (payload) => {
      if (!payload?.message) return;
      setMessages((prev) =>
        prev.some((m) => m.id === payload.message.id)
          ? prev
          : [...prev, payload.message],
      );

      if (payload.message.senderType === "STAFF") {
        setStaffTyping(false);
        if (isOpenRef.current) {
          socket.emit("chat:read", { conversationId: payload.conversationId });
        }
      }
    };

    const handleConvUpdated = (payload) => {
      if (!payload?.conversation) return;
      setConversation((prev) => ({
        ...prev,
        ...payload.conversation,
        guestSessionToken: prev?.guestSessionToken || sessionToken,
      }));
    };

    const handleTyping = (payload) => {
      if (payload?.actorType === "STAFF") {
        setStaffTyping(Boolean(payload.isTyping));
      }
    };

    socket.on("chat:message", handleMessage);
    socket.on("chat:conversation-updated", handleConvUpdated);
    socket.on("chat:typing", handleTyping);

    return () => {
      socket.off("chat:message", handleMessage);
      socket.off("chat:conversation-updated", handleConvUpdated);
      socket.off("chat:typing", handleTyping);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [sessionToken]);

  useEffect(() => {
    if (!isOpen || !conversation?.id) return;
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    if (conversation.unreadForGuest > 0) {
      if (socketRef.current?.connected) {
        socketRef.current.emit("chat:read", { conversationId: conversation.id });
      } else {
        markGuestChatReadRest(sessionToken).catch(() => {});
      }
      setConversation((prev) => (prev ? { ...prev, unreadForGuest: 0 } : prev));
    }
  }, [isOpen, messages.length, conversation?.id, conversation?.unreadForGuest, sessionToken]);

  async function handleStartChat(e) {
    e.preventDefault();
    setIsStarting(true);
    try {
      const data = await createOrResumeGuestChat({
        ...(guestName.trim() ? { guestName: guestName.trim() } : {}),
        ...(guestEmail.trim() ? { guestEmail: guestEmail.trim() } : {}),
        ...(bookingCode.trim() ? { bookingCode: bookingCode.trim().toUpperCase() } : {}),
        ...(lookupToken ? { lookupToken } : {}),
      });
      setConversation(data.conversation);
      setMessages(data.messages || []);
    } finally {
      setIsStarting(false);
    }
  }

  function handleDraftChange(e) {
    const val = e.target.value;
    setDraft(val);
    if (!socketRef.current?.connected || !conversation?.id) return;

    socketRef.current.emit("chat:typing", {
      conversationId: conversation.id,
      isTyping: Boolean(val.trim()),
    });

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socketRef.current?.emit("chat:typing", {
        conversationId: conversation.id,
        isTyping: false,
      });
    }, 1500);
  }

  async function handleSend(e) {
    e.preventDefault();
    const content = draft.trim();
    if (!content || isSending) return;

    setDraft("");
    setIsSending(true);
    try {
      if (socketRef.current?.connected) {
        socketRef.current.emit("chat:typing", {
          conversationId: conversation.id,
          isTyping: false,
        });
        await new Promise((resolve, reject) => {
          socketRef.current.emit("chat:send", { content }, (ack) => {
            if (ack?.ok) resolve(ack);
            else reject(new Error(ack?.error || "Failed to send"));
          });
        });
      } else {
        const res = await sendGuestChatMessageRest(content, sessionToken);
        if (res?.message) {
          setMessages((prev) =>
            prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message],
          );
        }
      }
    } finally {
      setIsSending(false);
    }
  }

  const unreadBadge = conversation?.unreadForGuest || 0;

  return (
    <WidgetRoot>
      {!isOpen ? (
        <Launcher type="button" onClick={() => setIsOpen(true)}>
          <HiOutlineChatBubbleLeftRight />
          <span>Concierge Chat</span>
          {unreadBadge > 0 && <UnreadPill>{unreadBadge}</UnreadPill>}
        </Launcher>
      ) : (
        <Panel>
          <PanelHeader>
            <HeaderTitle>
              <strong>Concierge Live Chat</strong>
              <span>
                {conversation?.booking?.bookingCode
                  ? `Linked to ${conversation.booking.bookingCode}`
                  : "Front Desk & Guest Relations"}
              </span>
            </HeaderTitle>
            <CloseBtn
              type="button"
              aria-label="Close chat"
              onClick={() => setIsOpen(false)}
            >
              <HiOutlineXMark />
            </CloseBtn>
          </PanelHeader>

          {!conversation ? (
            <SetupForm onSubmit={handleStartChat}>
              <p>
                Connect directly with our reception desk for check-in requests,
                cabin questions, or special arrangements.
              </p>

              <label>
                Your name
                <input
                  placeholder="Nguyễn Văn An"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                />
              </label>

              <label>
                Email (optional)
                <input
                  type="email"
                  placeholder="guest@example.com"
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                />
              </label>

              <label>
                Reservation code (optional)
                <input
                  placeholder="TWO-261213-A1B2"
                  value={bookingCode}
                  onChange={(e) => setBookingCode(e.target.value)}
                />
              </label>

              <StartBtn type="submit" disabled={isStarting}>
                {isStarting ? "Connecting..." : "Start Live Chat"}
              </StartBtn>
            </SetupForm>
          ) : (
            <>
              <MessagesBody>
                {messages.map((msg) => (
                  <BubbleWrap key={msg.id} $sender={msg.senderType}>
                    <Bubble $sender={msg.senderType}>{msg.content}</Bubble>
                    {msg.senderType !== "SYSTEM" && (
                      <BubbleMeta>
                        {msg.senderType === "STAFF" || msg.senderType === "AI"
                          ? `${msg.senderName} • `
                          : ""}
                        {format(new Date(msg.createdAt), "HH:mm")}
                      </BubbleMeta>
                    )}
                  </BubbleWrap>
                ))}
                <div ref={messagesEndRef} />
              </MessagesBody>

              {staffTyping && (
                <TypingNotice>Concierge is typing...</TypingNotice>
              )}

              <Composer onSubmit={handleSend}>
                <input
                  placeholder="Ask about check-in, breakfast, or cabins..."
                  value={draft}
                  onChange={handleDraftChange}
                />
                <button type="submit" disabled={isSending || !draft.trim()}>
                  <HiOutlinePaperAirplane />
                </button>
              </Composer>
            </>
          )}
        </Panel>
      )}
    </WidgetRoot>
  );
}
