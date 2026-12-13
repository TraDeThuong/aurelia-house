import prisma from "../lib/prisma.js";
import realtimeBus from "../realtime/realtimeBus.js";
import { executeAiTool, TOOL_DEFINITIONS } from "./aiToolsService.js";
import { normalizeText } from "./ragService.js";

function formatVnd(amount) {
  return `${Math.round(Number(amount || 0)).toLocaleString("vi-VN")} ₫`;
}

function getUpcomingWeekendRange(baseDate = new Date()) {
  const start = new Date(baseDate);
  start.setUTCHours(0, 0, 0, 0);
  const day = start.getUTCDay(); // 0 Sun .. 6 Sat
  let daysUntilFriday = (5 - day + 7) % 7;
  if (day === 5 || day === 6) {
    daysUntilFriday = 0;
  }
  start.setUTCDate(start.getUTCDate() + daysUntilFriday);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 2);
  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
  };
}

export function extractDateWindow(prompt) {
  const explicitDates = String(prompt).match(/\b20\d{2}-\d{2}-\d{2}\b/g);
  if (explicitDates && explicitDates.length >= 2) {
    return {
      startDate: explicitDates[0],
      endDate: explicitDates[1],
    };
  }

  const norm = normalizeText(prompt);
  if (norm.includes("cuoi tuan") || norm.includes("weekend")) {
    return getUpcomingWeekendRange();
  }

  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  if (norm.includes("ngay mai") || norm.includes("tomorrow")) {
    start.setUTCDate(start.getUTCDate() + 1);
  } else if (!norm.includes("hom nay") && !norm.includes("today")) {
    start.setUTCDate(start.getUTCDate() + 1);
  }
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 2);

  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
  };
}

function extractGuestCount(prompt) {
  const norm = normalizeText(prompt);
  const match = norm.match(/(\d+)\s*(nguoi|khach|guests?|pax|people)/);
  return match ? Math.max(1, Number(match[1])) : 2;
}

function extractLookbackDays(prompt) {
  const norm = normalizeText(prompt);
  const match = norm.match(/(\d+)\s*(ngay|days?)/);
  return match ? Math.min(365, Math.max(1, Number(match[1]))) : 7;
}

function buildActionCardsFromToolResults(toolCalls) {
  const cards = [];

  for (const call of toolCalls) {
    const res = call.result || {};
    if (call.name === "search_available_cabins" && Array.isArray(res.availableCabins)) {
      cards.push({
        type: "CABIN_AVAILABILITY",
        title: `Phòng trống ${res.startDate} → ${res.endDate} (≥ ${res.numGuests} khách)`,
        items: res.availableCabins.slice(0, 6).map((c) => ({
          id: c.id,
          name: `Cabin ${c.name}`,
          maxCapacity: c.maxCapacity,
          nightlyRate: c.nightlyRate,
          estimatedStaySubtotal: c.estimatedStaySubtotal,
          href: `/cabins`,
        })),
      });
    }

    if (call.name === "get_revenue_and_unpaid_summary") {
      cards.push({
        type: "REVENUE_SUMMARY",
        title: `Doanh thu ${res.days} ngày qua & Công nợ chưa thanh toán`,
        metrics: {
          days: res.days,
          bookingsCount: res.recentBookingsCount,
          totalRevenue: res.totalRevenue,
          paidRevenue: res.paidRevenue,
          unpaidCount: res.unpaidCount,
          unpaidAmount: res.unpaidAmount,
        },
        unpaidItems: (res.unpaidBookings || []).slice(0, 6).map((b) => ({
          id: b.id,
          bookingCode: b.bookingCode || `#${b.id}`,
          cabinName: `Cabin ${b.cabinName}`,
          guestName: b.guestName,
          startDate: b.startDate,
          status: b.status,
          totalPrice: b.totalPrice,
          href: `/bookings/${b.id}`,
        })),
      });
    }

    if (call.name === "get_today_operations_overview") {
      cards.push({
        type: "TODAY_OPERATIONS",
        title: "Vận hành hôm nay (Check-in / Check-out / Ghi chú)",
        occupiedCabinsCount: res.occupiedCabinsCount,
        arrivals: (res.arrivalsToday || []).map((a) => ({
          ...a,
          href: `/checkin/${a.id}`,
        })),
        departures: (res.departuresToday || []).map((d) => ({
          ...d,
          href: `/bookings/${d.id}`,
        })),
        specialNotes: (res.specialNotes || []).map((n) => ({
          ...n,
          href: `/bookings/${n.id}`,
        })),
      });
    }

    if (call.name === "get_resort_policies_rag" && Array.isArray(res.chunks)) {
      cards.push({
        type: "POLICY_RAG",
        title: "Thông tin từ Resort Knowledge Base (RAG)",
        chunks: res.chunks,
      });
    }
  }

  return cards;
}

async function runWithOpenAiTools({ systemPrompt, userPrompt }) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey || process.env.AI_FORCE_LOCAL === "true") {
    return null;
  }

  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const messages = [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ];
  const executedTools = [];

  for (let step = 0; step < 3; step += 1) {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        tools: TOOL_DEFINITIONS,
        tool_choice: "auto",
        temperature: 0.2,
      }),
    });

    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    const choice = data?.choices?.[0]?.message;
    if (!choice) return null;

    if (!choice.tool_calls || choice.tool_calls.length === 0) {
      return {
        answer: choice.content || "",
        toolCalls: executedTools,
        mode: "openai-tools",
      };
    }

    messages.push(choice);
    for (const tc of choice.tool_calls) {
      const fnName = tc.function?.name;
      let fnArgs = {};
      try {
        fnArgs = JSON.parse(tc.function?.arguments || "{}");
      } catch {
        fnArgs = {};
      }
      const toolResult = await executeAiTool(fnName, fnArgs);
      executedTools.push({ name: fnName, args: fnArgs, result: toolResult });
      messages.push({
        role: "tool",
        tool_call_id: tc.id,
        content: JSON.stringify(toolResult),
      });
    }
  }

  return null;
}

export async function runOperationsCopilot({ prompt }) {
  const llmResult = await runWithOpenAiTools({
    systemPrompt:
      "You are the AI Operations Copilot for The Wild Oasis Dalat resort PMS. Always call read-only tools before stating availability, revenue, unpaid bookings, or resort policies. Reply concisely in the user's language (Vietnamese or English).",
    userPrompt: prompt,
  }).catch(() => null);

  if (llmResult && llmResult.answer) {
    return {
      answer: llmResult.answer,
      mode: llmResult.mode,
      toolCalls: llmResult.toolCalls,
      cards: buildActionCardsFromToolResults(llmResult.toolCalls),
    };
  }

  // Deterministic Local Tool-Calling + RAG Planner (runs when no external LLM key is set)
  const norm = normalizeText(prompt);
  const toolCalls = [];
  const answerParts = [];

  const asksAvailability =
    norm.includes("phong") ||
    norm.includes("cabin") ||
    norm.includes("trong") ||
    norm.includes("available") ||
    norm.includes("cuoi tuan") ||
    norm.includes("weekend");

  const asksRevenueOrUnpaid =
    norm.includes("doanh thu") ||
    norm.includes("revenue") ||
    norm.includes("chua thanh toan") ||
    norm.includes("unpaid") ||
    norm.includes("cong no") ||
    norm.includes("tien");

  const asksTodayOps =
    norm.includes("hom nay") ||
    norm.includes("today") ||
    norm.includes("check-in") ||
    norm.includes("checkin") ||
    norm.includes("check out") ||
    norm.includes("ghi chu") ||
    norm.includes("notes");

  const asksPolicy =
    norm.includes("chinh sach") ||
    norm.includes("noi quy") ||
    norm.includes("an sang") ||
    norm.includes("breakfast") ||
    norm.includes("thue") ||
    norm.includes("tax") ||
    norm.includes("coc") ||
    norm.includes("deposit") ||
    norm.includes("gio") ||
    norm.includes("policy") ||
    norm.includes("shuttle") ||
    norm.includes("san bay");

  if (asksAvailability && !asksRevenueOrUnpaid) {
    const window = extractDateWindow(prompt);
    const numGuests = extractGuestCount(prompt);
    const args = { ...window, numGuests };
    const result = await executeAiTool("search_available_cabins", args);
    toolCalls.push({ name: "search_available_cabins", args, result });

    if (result.availableCabins.length === 0) {
      answerParts.push(
        `Từ ${result.startDate} đến ${result.endDate} hiện không còn cabin trống cho ${result.numGuests} khách.`,
      );
    } else {
      const list = result.availableCabins
        .map((c) => `Cabin ${c.name} (tối đa ${c.maxCapacity} khách, ${formatVnd(c.nightlyRate)}/đêm)`)
        .join("; ");
      answerParts.push(
        `Từ ${result.startDate} đến ${result.endDate} còn ${result.availableCount} cabin phù hợp cho ≥ ${result.numGuests} khách: ${list}.`,
      );
    }
  }

  if (asksRevenueOrUnpaid) {
    const days = extractLookbackDays(prompt);
    const args = { days };
    const result = await executeAiTool("get_revenue_and_unpaid_summary", args);
    toolCalls.push({ name: "get_revenue_and_unpaid_summary", args, result });

    answerParts.push(
      `Trong ${result.days} ngày qua có ${result.recentBookingsCount} đơn hợp lệ với tổng doanh thu ${formatVnd(result.totalRevenue)} (đã thu ${formatVnd(result.paidRevenue)}). Hiện có ${result.unpaidCount} đơn đang hoạt động chưa thanh toán với tổng dư nợ ${formatVnd(result.unpaidAmount)}.`,
    );
  }

  if (asksTodayOps) {
    const result = await executeAiTool("get_today_operations_overview", {});
    toolCalls.push({ name: "get_today_operations_overview", args: {}, result });

    answerParts.push(
      `Hôm nay đang có ${result.occupiedCabinsCount} cabin có khách ở, ${result.arrivalsToday.length} lượt sắp check-in và ${result.departuresToday.length} lượt check-out.`,
    );
  }

  if (asksPolicy || toolCalls.length === 0) {
    const args = { query: prompt };
    const result = await executeAiTool("get_resort_policies_rag", args);
    toolCalls.push({ name: "get_resort_policies_rag", args, result });

    if (result.chunks?.length) {
      answerParts.push(result.chunks.map((c) => c.content).join(" "));
    }
  }

  return {
    answer: answerParts.join("\n\n"),
    mode: "local-tools-rag",
    toolCalls,
    cards: buildActionCardsFromToolResults(toolCalls),
  };
}

export async function generateChatReplySuggestion({
  conversationId,
  mode = "DRAFT",
}) {
  const conversation = await prisma.conversation.findUnique({
    where: { id: Number(conversationId) },
    include: {
      booking: {
        include: { Cabins: true },
      },
      guest: true,
      messages: {
        orderBy: { createdAt: "desc" },
        take: 8,
      },
    },
  });

  if (!conversation) {
    return null;
  }

  const latestGuestMsgs = conversation.messages
    .filter((m) => m.senderType === "GUEST")
    .slice(0, 3)
    .reverse();

  const guestQuery =
    latestGuestMsgs.map((m) => m.content).join(" ") ||
    "Thông tin check-in và phòng trống";

  const norm = normalizeText(guestQuery);
  const toolCalls = [];
  const lines = [];

  const guestDisplayName =
    conversation.guest?.fullName || conversation.guestName || "Quý khách";

  // Check if guest asks about availability / rooms
  if (
    norm.includes("phong") ||
    norm.includes("cabin") ||
    norm.includes("trong") ||
    norm.includes("available") ||
    norm.includes("book") ||
    norm.includes("dat")
  ) {
    const window = extractDateWindow(guestQuery);
    const numGuests = extractGuestCount(guestQuery);
    const args = { ...window, numGuests };
    const avail = await executeAiTool("search_available_cabins", args);
    toolCalls.push({ name: "search_available_cabins", args, result: avail });

    if (avail.availableCabins.length > 0) {
      const top = avail.availableCabins
        .slice(0, 3)
        .map((c) => `Cabin ${c.name} (${c.maxCapacity} khách, ${formatVnd(c.nightlyRate)}/đêm)`)
        .join(", ");
      lines.push(
        `Hiện từ ${avail.startDate} đến ${avail.endDate}, resort đang còn trống: ${top}.`,
      );
    } else {
      lines.push(
        `Hiện từ ${avail.startDate} đến ${avail.endDate} các cabin phù hợp ${avail.numGuests} khách đã kín lịch, quý khách vui lòng chọn ngày lân cận ạ.`,
      );
    }
  }

  // Always retrieve relevant RAG policy chunks
  const ragArgs = { query: guestQuery };
  const ragResult = await executeAiTool("get_resort_policies_rag", ragArgs);
  toolCalls.push({ name: "get_resort_policies_rag", args: ragArgs, result: ragResult });

  if (conversation.booking) {
    const b = conversation.booking;
    lines.push(
      `Về đơn ${b.bookingCode || `#${b.id}`} tại Cabin ${b.Cabins?.name ?? "-"} (${b.startDate.toISOString().slice(0, 10)} → ${b.endDate.toISOString().slice(0, 10)}), trạng thái hiện tại là "${b.status}" (${b.isPaid ? "đã thanh toán" : "chưa thanh toán"}).`,
    );
  }

  if (ragResult.chunks?.length > 0) {
    lines.push(ragResult.chunks[0].content);
  }

  const prefix =
    mode === "AUTO_REPLY"
      ? `Chào ${guestDisplayName}, mình là Aria — Trợ lý AI của The Wild Oasis (lễ tân sẽ tham gia ngay nếu cần hỗ trợ thêm). `
      : `Chào ${guestDisplayName}, `;

  const draft = `${prefix}${lines.join(" ")}`.trim();

  // If OpenAI key is set, polish the draft using the executed tool results
  if (process.env.OPENAI_API_KEY && process.env.AI_FORCE_LOCAL !== "true") {
    try {
      const llmResp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || "gpt-4o-mini",
          temperature: 0.3,
          messages: [
            {
              role: "system",
              content:
                "You are a warm, accurate luxury resort concierge at The Wild Oasis Dalat. Craft a concise reply grounded ONLY in the verified tool context below. Match the guest's language.",
            },
            {
              role: "user",
              content: `Guest query: "${guestQuery}"\nMode: ${mode}\nVerified DB & RAG context:\n${JSON.stringify(toolCalls)}\nBooking: ${JSON.stringify(conversation.booking || null)}`,
            },
          ],
        }),
      });
      if (llmResp.ok) {
        const json = await llmResp.json();
        const llmDraft = json?.choices?.[0]?.message?.content?.trim();
        if (llmDraft) {
          return { draft: llmDraft, toolCalls, citations: ragResult.chunks };
        }
      }
    } catch {
      // Fallback cleanly to deterministic grounded draft
    }
  }

  return {
    draft,
    toolCalls,
    citations: ragResult.chunks,
  };
}

export async function handleAutoRespondIfUnanswered({
  conversationId,
  triggerMessageId,
}) {
  const convId = Number(conversationId);
  const msgId = Number(triggerMessageId);

  const conversation = await prisma.conversation.findUnique({
    where: { id: convId },
    select: { id: true, status: true },
  });

  if (!conversation || conversation.status !== "OPEN") {
    return { skipped: true, reason: "CONVERSATION_NOT_OPEN" };
  }

  const laterReply = await prisma.message.findFirst({
    where: {
      conversationID: convId,
      id: { gt: msgId },
      senderType: { in: ["STAFF", "AI"] },
    },
    select: { id: true },
  });

  if (laterReply) {
    return { skipped: true, reason: "STAFF_ALREADY_REPLIED" };
  }

  const suggestion = await generateChatReplySuggestion({
    conversationId: convId,
    mode: "AUTO_REPLY",
  });
  if (!suggestion?.draft) {
    return { skipped: true, reason: "EMPTY_SUGGESTION" };
  }

  const now = new Date();
  const { aiMessage, updatedConv } = await prisma.$transaction(async (tx) => {
    // Re-check inside transaction to avoid duplicate AI auto-replies
    const raceReply = await tx.message.findFirst({
      where: {
        conversationID: convId,
        id: { gt: msgId },
        senderType: { in: ["STAFF", "AI"] },
      },
      select: { id: true },
    });
    if (raceReply) {
      return { aiMessage: null, updatedConv: null };
    }

    const msg = await tx.message.create({
      data: {
        conversationID: convId,
        senderType: "AI",
        senderName: "Aria (AI Concierge)",
        content: suggestion.draft,
      },
    });

    const conv = await tx.conversation.update({
      where: { id: convId },
      data: {
        lastMessageAt: now,
        unreadForGuest: { increment: 1 },
      },
      include: {
        guest: true,
        booking: {
          include: { Cabins: { select: { id: true, name: true } } },
        },
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    return { aiMessage: msg, updatedConv: conv };
  });

  if (!aiMessage) {
    return { skipped: true, reason: "STAFF_ALREADY_REPLIED" };
  }

  await realtimeBus.emitChatEvent("chat:message", {
    conversationId: convId,
    message: aiMessage,
  });

  await realtimeBus.emitChatEvent("chat:conversation-updated", {
    conversation: {
      id: updatedConv.id,
      status: updatedConv.status,
      lastMessageAt: updatedConv.lastMessageAt,
      unreadForStaff: updatedConv.unreadForStaff,
      unreadForGuest: updatedConv.unreadForGuest,
      guestName: updatedConv.guestName,
      lastMessage: aiMessage,
    },
  });

  return { skipped: false, message: aiMessage };
}
