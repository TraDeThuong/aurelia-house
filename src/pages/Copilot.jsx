import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import styled from "styled-components";
import {
  HiOutlineCpuChip,
  HiOutlinePaperAirplane,
  HiOutlineSparkles,
  HiOutlineWrenchScrewdriver,
} from "react-icons/hi2";
import { queryAiCopilot } from "../services/apiAi";
import { formatCurrency } from "../utils/helpers";
import Button from "../ui/Button";
import Heading from "../ui/Heading";
import Tag from "../ui/Tag";

const QUICK_PROMPTS = [
  "Cuối tuần này còn phòng nào cho 4 người không?",
  "Tổng doanh thu 7 ngày qua và phòng nào đang chưa thanh toán?",
  "Hôm nay có khách nào check-in hoặc có ghi chú đặc biệt không?",
  "Chính sách giờ check-in, giá ăn sáng và thuế đặt cọc hiện tại?",
];

const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2.2rem;
`;

const Header = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 1.2rem;
`;

const Subtitle = styled.p`
  font-size: 1.45rem;
  color: var(--color-grey-500);
  margin-top: 0.4rem;
`;

const PromptChips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.9rem;
`;

const Chip = styled.button`
  padding: 0.85rem 1.4rem;
  border-radius: 999px;
  border: 1px solid var(--color-brand-200);
  background-color: var(--color-brand-50);
  color: var(--color-brand-800);
  font-size: 1.3rem;
  font-weight: 500;
  transition: all 0.2s ease;

  &:hover {
    background-color: var(--color-brand-100);
    border-color: var(--color-brand-500);
  }
`;

const FeedCard = styled.section`
  background-color: var(--color-grey-0);
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-md);
  box-shadow: var(--shadow-sm);
  padding: 2.4rem;
  display: flex;
  flex-direction: column;
  gap: 2rem;
  min-height: 44rem;
`;

const TurnBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
  padding-bottom: 1.8rem;
  border-bottom: 1px solid var(--color-grey-100);
`;

const UserBubble = styled.div`
  align-self: flex-end;
  max-width: 72%;
  padding: 1.1rem 1.6rem;
  border-radius: var(--border-radius-md);
  background-color: var(--color-brand-600);
  color: #faf7f2;
  font-size: 1.45rem;
  font-weight: 500;
`;

const AssistantPanel = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1.4rem;
  padding: 1.8rem 2rem;
  border-radius: var(--border-radius-md);
  background-color: var(--color-grey-50);
  border: 1px solid var(--color-grey-200);
`;

const AnswerText = styled.p`
  font-size: 1.48rem;
  line-height: 1.65;
  color: var(--color-grey-800);
  white-space: pre-wrap;
`;

const ToolsStrip = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.8rem;
  font-size: 1.2rem;
  color: var(--color-grey-500);
`;

const CardsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(30rem, 1fr));
  gap: 1.4rem;
`;

const ActionCard = styled.div`
  background-color: var(--color-grey-0);
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-sm);
  padding: 1.6rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;

  & h4 {
    font-size: 1.45rem;
    font-weight: 700;
    color: var(--color-grey-800);
  }
`;

const CardRow = styled(Link)`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.8rem;
  padding: 0.8rem 1rem;
  border-radius: var(--border-radius-sm);
  background-color: var(--color-grey-50);
  border: 1px solid var(--color-grey-200);
  font-size: 1.3rem;

  &:hover {
    border-color: var(--color-brand-500);
  }
`;

const Composer = styled.form`
  display: flex;
  gap: 1rem;

  & input {
    flex: 1;
    padding: 1.2rem 1.6rem;
    border: 1px solid var(--color-grey-300);
    border-radius: var(--border-radius-sm);
    background-color: var(--color-grey-0);
    font-size: 1.45rem;
  }
`;

function renderActionCard(card, idx) {
  if (card.type === "CABIN_AVAILABILITY") {
    return (
      <ActionCard key={`${card.type}-${idx}`}>
        <h4>{card.title}</h4>
        {card.items.length === 0 ? (
          <p style={{ fontSize: "1.3rem", color: "var(--color-grey-500)" }}>
            Không còn cabin trống phù hợp.
          </p>
        ) : (
          card.items.map((item) => (
            <CardRow key={item.id} to={item.href}>
              <span>
                <strong>{item.name}</strong> • Max {item.maxCapacity} khách
              </span>
              <span style={{ fontFamily: "var(--font-mono)", fontWeight: 700 }}>
                {formatCurrency(item.nightlyRate)}/đêm
              </span>
            </CardRow>
          ))
        )}
      </ActionCard>
    );
  }

  if (card.type === "REVENUE_SUMMARY") {
    const m = card.metrics || {};
    return (
      <ActionCard key={`${card.type}-${idx}`}>
        <h4>{card.title}</h4>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.8rem" }}>
          <Tag type="green">Doanh thu: {formatCurrency(m.totalRevenue)}</Tag>
          <Tag type="blue">Đã thu: {formatCurrency(m.paidRevenue)}</Tag>
          <Tag type="yellow">
            Chưa thu ({m.unpaidCount}): {formatCurrency(m.unpaidAmount)}
          </Tag>
        </div>
        {card.unpaidItems?.map((u) => (
          <CardRow key={u.id} to={u.href}>
            <span>
              <strong>{u.cabinName}</strong> • {u.guestName} ({u.bookingCode})
            </span>
            <span style={{ fontFamily: "var(--font-mono)", color: "var(--color-yellow-700)", fontWeight: 700 }}>
              {formatCurrency(u.totalPrice)}
            </span>
          </CardRow>
        ))}
      </ActionCard>
    );
  }

  if (card.type === "TODAY_OPERATIONS") {
    return (
      <ActionCard key={`${card.type}-${idx}`}>
        <h4>{card.title}</h4>
        <div style={{ display: "flex", gap: "0.8rem", flexWrap: "wrap" }}>
          <Tag type="green">{card.occupiedCabinsCount} Đang ở</Tag>
          <Tag type="blue">{card.arrivals?.length || 0} Sắp check-in</Tag>
          <Tag type="silver">{card.departures?.length || 0} Sắp check-out</Tag>
        </div>
        {card.arrivals?.map((a) => (
          <CardRow key={`arr-${a.id}`} to={a.href}>
            <span>
              Check-in: <strong>Cabin {a.cabinName}</strong> • {a.guestName}
            </span>
            <Tag type={a.isPaid ? "green" : "yellow"}>
              {a.isPaid ? "Paid" : "Unpaid"}
            </Tag>
          </CardRow>
        ))}
        {card.specialNotes?.map((n) => (
          <CardRow key={`note-${n.id}`} to={n.href}>
            <span>
              Note Cabin {n.cabinName}: {n.observations}
            </span>
          </CardRow>
        ))}
      </ActionCard>
    );
  }

  if (card.type === "POLICY_RAG") {
    return (
      <ActionCard key={`${card.type}-${idx}`}>
        <h4>{card.title}</h4>
        {card.chunks?.map((c) => (
          <div
            key={c.id}
            style={{
              padding: "0.9rem 1.1rem",
              borderRadius: "var(--border-radius-sm)",
              backgroundColor: "var(--color-grey-50)",
              border: "1px solid var(--color-grey-200)",
              fontSize: "1.3rem",
            }}
          >
            <strong>{c.title}</strong>
            <p style={{ marginTop: "0.3rem", color: "var(--color-grey-600)" }}>
              {c.content}
            </p>
          </div>
        ))}
      </ActionCard>
    );
  }

  return null;
}

export default function Copilot() {
  const [prompt, setPrompt] = useState("");
  const [turns, setTurns] = useState([]);

  const { mutate: askCopilot, isPending } = useMutation({
    mutationFn: queryAiCopilot,
    onSuccess: (data, askedPrompt) => {
      setTurns((prev) => [
        ...prev,
        {
          id: Date.now(),
          prompt: askedPrompt,
          ...data,
        },
      ]);
      setPrompt("");
    },
    onError: (err) => toast.error(err.message),
  });

  function handleSubmit(e) {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || isPending) return;
    askCopilot(trimmed);
  }

  return (
    <Wrapper>
      <Header>
        <div>
          <Heading as="h1">AI Operations Copilot</Heading>
          <Subtitle>
            Tra cứu phòng trống, doanh thu, công nợ và chính sách resort bằng tiếng
            Việt tự nhiên qua Read-only Function Calling &amp; RAG.
          </Subtitle>
        </div>
        <Tag type="indigo">
          <HiOutlineCpuChip /> Tool Use + RAG Grounded
        </Tag>
      </Header>

      <PromptChips>
        {QUICK_PROMPTS.map((q) => (
          <Chip
            key={q}
            type="button"
            disabled={isPending}
            onClick={() => askCopilot(q)}
          >
            <HiOutlineSparkles style={{ marginRight: "0.5rem", verticalAlign: "middle" }} />
            {q}
          </Chip>
        ))}
      </PromptChips>

      <FeedCard>
        {turns.length === 0 ? (
          <div
            style={{
              margin: "auto",
              textAlign: "center",
              maxWidth: "48rem",
              color: "var(--color-grey-500)",
            }}
          >
            Chọn một câu hỏi gợi ý phía trên hoặc nhập yêu cầu bên dưới để Copilot
            truy vấn dữ liệu MySQL thực tế và trả về Action Cards.
          </div>
        ) : (
          turns.map((turn) => (
            <TurnBlock key={turn.id}>
              <UserBubble>{turn.prompt}</UserBubble>
              <AssistantPanel>
                <ToolsStrip>
                  <HiOutlineWrenchScrewdriver />
                  <span>Tools executed:</span>
                  {turn.toolCalls?.map((t, i) => (
                    <Tag key={`${t.name}-${i}`} type="indigo">
                      {t.name}
                    </Tag>
                  ))}
                </ToolsStrip>

                <AnswerText>{turn.answer}</AnswerText>

                {turn.cards?.length > 0 && (
                  <CardsGrid>
                    {turn.cards.map((card, i) => renderActionCard(card, i))}
                  </CardsGrid>
                )}
              </AssistantPanel>
            </TurnBlock>
          ))
        )}
      </FeedCard>

      <Composer onSubmit={handleSubmit}>
        <input
          placeholder="Hỏi AI Copilot (VD: Cuối tuần này còn phòng nào cho 4 người không?)..."
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
        <Button type="submit" disabled={isPending || !prompt.trim()}>
          <HiOutlinePaperAirplane style={{ marginRight: "0.5rem" }} />
          {isPending ? "Đang truy vấn..." : "Hỏi Copilot"}
        </Button>
      </Composer>
    </Wrapper>
  );
}
