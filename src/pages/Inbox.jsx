import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Link } from "react-router-dom";
import { io } from "socket.io-client";
import toast from "react-hot-toast";
import styled from "styled-components";
import {
  HiOutlineCalendarDays,
  HiOutlineCheckCircle,
  HiOutlinePaperAirplane,
  HiOutlineSparkles,
  HiOutlineUser,
} from "react-icons/hi2";
import { suggestAiChatDraft } from "../services/apiAi";
import { getAuthToken } from "../services/apiClient";
import {
  getStaffConversationDetail,
  getStaffConversations,
  markStaffChatReadRest,
  sendStaffChatMessageRest,
  updateStaffConversationStatus,
} from "../services/apiChat";
import { formatCurrency } from "../utils/helpers";
import Button from "../ui/Button";
import Heading from "../ui/Heading";
import Spinner from "../ui/Spinner";
import Tag from "../ui/Tag";

const SOCKET_URL = import.meta.env.VITE_API_URL || window.location.origin;

const InboxWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2rem;
`;

const TopBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 1.2rem;
`;

const FilterPills = styled.div`
  display: flex;
  gap: 0.6rem;
`;

const FilterPill = styled.button`
  padding: 0.7rem 1.4rem;
  border-radius: var(--border-radius-sm);
  border: 1px solid
    ${(props) =>
      props.$active ? "var(--color-brand-600)" : "var(--color-grey-200)"};
  background-color: ${(props) =>
    props.$active ? "var(--color-brand-600)" : "var(--color-grey-0)"};
  color: ${(props) => (props.$active ? "#faf7f2" : "var(--color-grey-700)")};
  font-size: 1.35rem;
  font-weight: 600;
`;

const ThreePane = styled.div`
  display: grid;
  grid-template-columns: 26rem minmax(36rem, 1fr) 27rem;
  height: calc(100vh - 22rem);
  min-height: 54rem;
  background-color: var(--color-grey-0);
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-md);
  box-shadow: var(--shadow-sm);
  overflow: hidden;

  @media (max-width: 1180px) {
    grid-template-columns: 24rem minmax(0, 1fr);
  }
`;

const ThreadListPane = styled.aside`
  border-right: 1px solid var(--color-grey-200);
  display: flex;
  flex-direction: column;
  min-height: 0;
`;

const SearchBox = styled.div`
  padding: 1.2rem;
  border-bottom: 1px solid var(--color-grey-200);

  & input {
    width: 100%;
    padding: 0.85rem 1.1rem;
    border: 1px solid var(--color-grey-200);
    border-radius: var(--border-radius-sm);
    background-color: var(--color-grey-50);
    font-size: 1.35rem;
  }
`;

const ThreadList = styled.div`
  flex: 1;
  overflow-y: auto;
`;

const ThreadItem = styled.button`
  width: 100%;
  text-align: left;
  padding: 1.4rem 1.6rem;
  border: none;
  border-bottom: 1px solid var(--color-grey-100);
  background-color: ${(props) =>
    props.$selected ? "var(--color-brand-100)" : "transparent"};
  display: flex;
  flex-direction: column;
  gap: 0.45rem;

  &:hover {
    background-color: ${(props) =>
      props.$selected ? "var(--color-brand-100)" : "var(--color-grey-50)"};
  }
`;

const ThreadHead = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.6rem;
  font-weight: 600;
  color: var(--color-grey-800);
`;

const UnreadDot = styled.span`
  min-width: 2rem;
  height: 2rem;
  padding: 0 0.55rem;
  border-radius: 999px;
  background-color: var(--color-brand-600);
  color: #faf7f2;
  font-size: 1.1rem;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
`;

const ThreadPreview = styled.p`
  font-size: 1.25rem;
  color: var(--color-grey-500);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const ChatPane = styled.section`
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
  border-right: 1px solid var(--color-grey-200);
`;

const ChatHeader = styled.header`
  padding: 1.4rem 2rem;
  border-bottom: 1px solid var(--color-grey-200);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.2rem;
`;

const MessagesScroll = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 2rem;
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
  background-color: var(--color-grey-50);
`;

const MsgWrap = styled.div`
  display: flex;
  flex-direction: column;
  align-items: ${(props) =>
    props.$sender === "STAFF"
      ? "flex-end"
      : props.$sender === "SYSTEM"
        ? "center"
        : "flex-start"};
`;

const MsgBubble = styled.div`
  max-width: ${(props) => (props.$sender === "SYSTEM" ? "90%" : "72%")};
  padding: ${(props) =>
    props.$sender === "SYSTEM" ? "0.6rem 1.2rem" : "1rem 1.4rem"};
  border-radius: var(--border-radius-md);
  font-size: ${(props) => (props.$sender === "SYSTEM" ? "1.2rem" : "1.4rem")};
  line-height: 1.5;
  white-space: pre-wrap;
  background-color: ${(props) =>
    props.$sender === "STAFF"
      ? "var(--color-brand-600)"
      : props.$sender === "SYSTEM"
        ? "var(--color-grey-100)"
        : "var(--color-grey-0)"};
  color: ${(props) =>
    props.$sender === "STAFF" ? "#faf7f2" : "var(--color-grey-800)"};
  border: ${(props) =>
    props.$sender === "GUEST" ? "1px solid var(--color-grey-200)" : "none"};
`;

const MsgMeta = styled.span`
  margin-top: 0.3rem;
  font-size: 1.1rem;
  color: var(--color-grey-400);
`;

const ReplyBar = styled.form`
  padding: 1.2rem 1.6rem;
  border-top: 1px solid var(--color-grey-200);
  display: flex;
  align-items: center;
  gap: 0.8rem;
  background-color: var(--color-grey-0);

  & input {
    flex: 1;
    min-width: 0;
    padding: 0.95rem 1.2rem;
    border: 1px solid var(--color-grey-300);
    border-radius: var(--border-radius-sm);
    background-color: var(--color-grey-50);
    font-size: 1.4rem;
  }

  & button {
    flex-shrink: 0;
    white-space: nowrap;
  }
`;

const ContextPane = styled.aside`
  padding: 2rem;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 1.8rem;
  background-color: var(--color-grey-0);

  @media (max-width: 1180px) {
    display: none;
  }
`;

const ContextCard = styled.div`
  padding: 1.4rem 1.6rem;
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-sm);
  background-color: var(--color-grey-50);
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
  font-size: 1.3rem;
`;

const EmptyCenter = styled.div`
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-grey-500);
  font-size: 1.5rem;
`;

export default function Inbox() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [guestTypingMap, setGuestTypingMap] = useState({});

  const socketRef = useRef(null);
  const messagesEndRef = useRef(null);
  const typingTimerRef = useRef(null);

  const { data: listData, isLoading: isListLoading } = useQuery({
    queryKey: ["staff-chat-conversations", statusFilter, search],
    queryFn: () => getStaffConversations({ status: statusFilter, search }),
  });

  const conversations = listData?.data ?? [];
  const activeConversationId =
    selectedId && conversations.some((c) => c.id === selectedId)
      ? selectedId
      : conversations[0]?.id ?? null;

  const { data: detailData, isLoading: isDetailLoading } = useQuery({
    queryKey: ["staff-chat-detail", activeConversationId],
    queryFn: () => getStaffConversationDetail(activeConversationId),
    enabled: Boolean(activeConversationId),
  });

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return undefined;

    const socket = io(`${SOCKET_URL}/chat`, {
      auth: (cb) => cb({ token: getAuthToken() }),
      transports: ["websocket", "polling"],
      reconnectionAttempts: 5,
    });
    socketRef.current = socket;

    const handleTyping = (payload) => {
      if (payload?.actorType !== "GUEST") return;
      setGuestTypingMap((prev) => ({
        ...prev,
        [payload.conversationId]: Boolean(payload.isTyping),
      }));
    };

    const handleMessage = (payload) => {
      if (payload?.message?.senderType === "GUEST") {
        setGuestTypingMap((prev) => ({
          ...prev,
          [payload.conversationId]: false,
        }));
      }
      queryClient.invalidateQueries({ queryKey: ["staff-chat-unread"] });
      queryClient.invalidateQueries({ queryKey: ["staff-chat-conversations"] });
      if (payload?.conversationId) {
        queryClient.invalidateQueries({
          queryKey: ["staff-chat-detail", Number(payload.conversationId)],
        });
      }
    };

    socket.on("chat:typing", handleTyping);
    socket.on("chat:message", handleMessage);

    return () => {
      socket.off("chat:typing", handleTyping);
      socket.off("chat:message", handleMessage);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [queryClient]);

  useEffect(() => {
    if (!activeConversationId) return;
    if (socketRef.current?.connected) {
      socketRef.current.emit("chat:join", { conversationId: activeConversationId });
      socketRef.current.emit("chat:read", { conversationId: activeConversationId });
    } else {
      markStaffChatReadRest(activeConversationId)
        .then(() => {
          queryClient.invalidateQueries({ queryKey: ["staff-chat-unread"] });
          queryClient.invalidateQueries({ queryKey: ["staff-chat-conversations"] });
        })
        .catch(() => {});
    }
  }, [activeConversationId, detailData?.messages?.length, queryClient]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [detailData?.messages?.length, activeConversationId]);

  const { mutate: sendReply, isPending: isSending } = useMutation({
    mutationFn: async (content) => {
      if (socketRef.current?.connected) {
        return new Promise((resolve, reject) => {
          socketRef.current.emit(
            "chat:send",
            { conversationId: activeConversationId, content },
            (ack) => {
              if (ack?.ok) resolve(ack);
              else reject(new Error(ack?.error || "Failed to send message"));
            },
          );
        });
      }
      return sendStaffChatMessageRest(activeConversationId, content);
    },
    onSuccess: () => {
      setReplyDraft("");
      queryClient.invalidateQueries({
        queryKey: ["staff-chat-detail", activeConversationId],
      });
      queryClient.invalidateQueries({ queryKey: ["staff-chat-conversations"] });
      queryClient.invalidateQueries({ queryKey: ["staff-chat-unread"] });
    },
    onError: (err) => toast.error(err.message),
  });

  const { mutate: toggleStatus, isPending: isUpdatingStatus } = useMutation({
    mutationFn: ({ id, status }) => updateStaffConversationStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["staff-chat-conversations"] });
      queryClient.invalidateQueries({
        queryKey: ["staff-chat-detail", activeConversationId],
      });
    },
    onError: (err) => toast.error(err.message),
  });

  const { mutate: suggestDraft, isPending: isDrafting } = useMutation({
    mutationFn: () => suggestAiChatDraft(activeConversationId),
    onSuccess: (data) => {
      if (data?.draft) {
        setReplyDraft(data.draft);
        toast.success("AI draft generated from DB & Resort RAG");
      }
    },
    onError: (err) => toast.error(err.message),
  });

  function handleReplyChange(e) {
    const val = e.target.value;
    setReplyDraft(val);
    if (!socketRef.current?.connected || !activeConversationId) return;

    socketRef.current.emit("chat:typing", {
      conversationId: activeConversationId,
      isTyping: Boolean(val.trim()),
    });

    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      socketRef.current?.emit("chat:typing", {
        conversationId: activeConversationId,
        isTyping: false,
      });
    }, 1500);
  }

  function handleSendSubmit(e) {
    e.preventDefault();
    const trimmed = replyDraft.trim();
    if (!trimmed || !activeConversationId || isSending) return;
    socketRef.current?.emit("chat:typing", {
      conversationId: activeConversationId,
      isTyping: false,
    });
    sendReply(trimmed);
  }

  const activeConv = detailData?.conversation;
  const messages = detailData?.messages ?? [];
  const linkedBooking = activeConv?.booking;
  const linkedGuest = activeConv?.guest;
  const recentBookings = detailData?.recentBookings ?? [];

  return (
    <InboxWrapper>
      <TopBar>
        <div>
          <Heading as="h1">Guest Live Inbox</Heading>
        </div>

        <FilterPills>
          {["ALL", "OPEN", "RESOLVED"].map((tab) => (
            <FilterPill
              key={tab}
              type="button"
              $active={statusFilter === tab}
              onClick={() => setStatusFilter(tab)}
            >
              {tab === "ALL" ? "All Threads" : tab === "OPEN" ? "Open" : "Resolved"}
            </FilterPill>
          ))}
        </FilterPills>
      </TopBar>

      <ThreePane>
        <ThreadListPane>
          <SearchBox>
            <input
              placeholder="Search guest, email, or booking code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </SearchBox>

          <ThreadList>
            {isListLoading ? (
              <Spinner />
            ) : conversations.length === 0 ? (
              <div style={{ padding: "2.4rem", textAlign: "center", color: "var(--color-grey-500)" }}>
                No guest conversations yet.
              </div>
            ) : (
              conversations.map((conv) => (
                <ThreadItem
                  key={conv.id}
                  type="button"
                  $selected={conv.id === activeConversationId}
                  onClick={() => setSelectedId(conv.id)}
                >
                  <ThreadHead>
                    <span>{conv.guestName}</span>
                    {conv.unreadForStaff > 0 ? (
                      <UnreadDot>{conv.unreadForStaff}</UnreadDot>
                    ) : (
                      <span style={{ fontSize: "1.1rem", color: "var(--color-grey-400)" }}>
                        {format(new Date(conv.lastMessageAt), "HH:mm")}
                      </span>
                    )}
                  </ThreadHead>

                  <div style={{ display: "flex", gap: "0.6rem", alignItems: "center" }}>
                    <Tag type={conv.status === "OPEN" ? "green" : "silver"}>
                      {conv.status}
                    </Tag>
                    {conv.booking?.bookingCode && (
                      <span
                        style={{
                          fontFamily: "var(--font-mono)",
                          fontSize: "1.1rem",
                          color: "var(--color-brand-700)",
                        }}
                      >
                        {conv.booking.bookingCode}
                      </span>
                    )}
                  </div>

                  <ThreadPreview>
                    {guestTypingMap[conv.id]
                      ? "Guest is typing..."
                      : conv.lastMessage?.content || "No messages"}
                  </ThreadPreview>
                </ThreadItem>
              ))
            )}
          </ThreadList>
        </ThreadListPane>

        <ChatPane>
          {!activeConversationId ? (
            <EmptyCenter>Select a conversation to reply</EmptyCenter>
          ) : isDetailLoading ? (
            <Spinner />
          ) : (
            <>
              <ChatHeader>
                <div>
                  <div style={{ fontWeight: 700, fontSize: "1.65rem" }}>
                    {activeConv?.guestName}
                  </div>
                  <div style={{ fontSize: "1.25rem", color: "var(--color-grey-500)" }}>
                    {activeConv?.guestEmail || "Guest Portal visitor"}
                  </div>
                </div>

                <Button
                  size="small"
                  variation={activeConv?.status === "OPEN" ? "secondary" : "primary"}
                  disabled={isUpdatingStatus}
                  style={{ whiteSpace: "nowrap", flexShrink: 0 }}
                  onClick={() =>
                    toggleStatus({
                      id: activeConversationId,
                      status: activeConv?.status === "OPEN" ? "RESOLVED" : "OPEN",
                    })
                  }
                >
                  <HiOutlineCheckCircle />
                  {activeConv?.status === "OPEN" ? "Mark Resolved" : "Reopen"}
                </Button>
              </ChatHeader>

              <MessagesScroll>
                {messages.map((msg) => (
                  <MsgWrap key={msg.id} $sender={msg.senderType}>
                    <MsgBubble $sender={msg.senderType}>{msg.content}</MsgBubble>
                    {msg.senderType !== "SYSTEM" && (
                      <MsgMeta>
                        {msg.senderType === "AI" ? "🤖 " : ""}
                        {msg.senderName} • {format(new Date(msg.createdAt), "dd/MM HH:mm")}
                        {msg.senderType === "STAFF" && msg.readAt ? " • Read" : ""}
                      </MsgMeta>
                    )}
                  </MsgWrap>
                ))}
                {guestTypingMap[activeConversationId] && (
                  <div
                    style={{
                      fontSize: "1.25rem",
                      color: "var(--color-grey-500)",
                      fontStyle: "italic",
                    }}
                  >
                    {activeConv?.guestName || "Guest"} is typing...
                  </div>
                )}
                <div ref={messagesEndRef} />
              </MessagesScroll>

              <ReplyBar onSubmit={handleSendSubmit}>
                <Button
                  type="button"
                  variation="secondary"
                  disabled={isDrafting || !activeConversationId}
                  onClick={() => suggestDraft()}
                  title="Suggest AI Reply"
                >
                  <HiOutlineSparkles style={{ marginRight: "0.4rem" }} />
                  {isDrafting ? "Drafting..." : "Gợi ý trả lời"}
                </Button>
                <input
                  placeholder="Write a reply to the guest..."
                  value={replyDraft}
                  onChange={handleReplyChange}
                />
                <Button type="submit" disabled={isSending || !replyDraft.trim()}>
                  <HiOutlinePaperAirplane style={{ marginRight: "0.5rem" }} />
                  Send
                </Button>
              </ReplyBar>
            </>
          )}
        </ChatPane>

        <ContextPane>
          <Heading as="h3">Guest &amp; Stay Context</Heading>

          {!activeConv ? (
            <p style={{ color: "var(--color-grey-500)", fontSize: "1.35rem" }}>
              Select a thread to inspect booking context.
            </p>
          ) : (
            <>
              <ContextCard>
                <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", fontWeight: 700 }}>
                  <HiOutlineUser />
                  {linkedGuest?.fullName || activeConv.guestName}
                </div>
                {(linkedGuest?.email || activeConv.guestEmail) && (
                  <div>{linkedGuest?.email || activeConv.guestEmail}</div>
                )}
                {linkedGuest?.nationality && (
                  <div>
                    Nationality: <strong>{linkedGuest.nationality}</strong>
                  </div>
                )}
                {linkedGuest?.nationalID && (
                  <div>ID: {linkedGuest.nationalID}</div>
                )}
              </ContextCard>

              {linkedBooking ? (
                <ContextCard>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong style={{ fontFamily: "var(--font-mono)" }}>
                      {linkedBooking.bookingCode || `#${linkedBooking.id}`}
                    </strong>
                    <Tag type={linkedBooking.isPaid ? "green" : "yellow"}>
                      {linkedBooking.isPaid ? "Paid" : "Unpaid"}
                    </Tag>
                  </div>

                  <div>
                    Cabin <strong>{linkedBooking.cabin?.name}</strong> •{" "}
                    {linkedBooking.numNights} nights ({linkedBooking.numGuests} guests)
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <HiOutlineCalendarDays />
                    {format(new Date(linkedBooking.startDate), "dd/MM/yyyy")} &rarr;{" "}
                    {format(new Date(linkedBooking.endDate), "dd/MM/yyyy")}
                  </div>

                  <div>
                    Status:{" "}
                    <Tag type={linkedBooking.status === "checked-in" ? "green" : "blue"}>
                      {linkedBooking.status}
                    </Tag>
                  </div>

                  <div>
                    Total:{" "}
                    <strong style={{ fontFamily: "var(--font-mono)" }}>
                      {formatCurrency(linkedBooking.totalPrice)}
                    </strong>
                  </div>

                  {linkedBooking.observations && (
                    <div style={{ fontSize: "1.2rem", color: "var(--color-grey-600)" }}>
                      Note: &ldquo;{linkedBooking.observations}&rdquo;
                    </div>
                  )}

                  <div style={{ display: "flex", gap: "0.8rem", marginTop: "0.4rem" }}>
                    <Link
                      to={`/bookings/${linkedBooking.id}`}
                      style={{
                        fontWeight: 600,
                        color: "var(--color-brand-700)",
                        textDecoration: "underline",
                      }}
                    >
                      Open Booking &rarr;
                    </Link>
                    {linkedBooking.status === "unconfirmed" && (
                      <Link
                        to={`/checkin/${linkedBooking.id}`}
                        style={{
                          fontWeight: 600,
                          color: "var(--color-green-700)",
                          textDecoration: "underline",
                        }}
                      >
                        Check In &rarr;
                      </Link>
                    )}
                  </div>
                </ContextCard>
              ) : (
                <ContextCard>
                  <span style={{ color: "var(--color-grey-500)" }}>
                    No reservation linked to this visitor yet.
                  </span>
                </ContextCard>
              )}

              {recentBookings.length > 1 && (
                <ContextCard>
                  <strong>Previous Reservations ({recentBookings.length})</strong>
                  {recentBookings.slice(1, 4).map((b) => (
                    <Link
                      key={b.id}
                      to={`/bookings/${b.id}`}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        color: "var(--color-brand-700)",
                      }}
                    >
                      <span>Cabin {b.cabin?.name}</span>
                      <span>{format(new Date(b.startDate), "dd/MM/yy")}</span>
                    </Link>
                  ))}
                </ContextCard>
              )}
            </>
          )}
        </ContextPane>
      </ThreePane>
    </InboxWrapper>
  );
}
