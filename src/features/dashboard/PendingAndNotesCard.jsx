import styled from "styled-components";
import { Link } from "react-router-dom";
import {
  HiOutlineBanknotes,
  HiOutlineChatBubbleBottomCenterText,
  HiOutlineSparkles,
} from "react-icons/hi2";
import DashboardBox from "./DashboardBox";
import Heading from "../../ui/Heading";
import Tag from "../../ui/Tag";
import Row from "../../ui/Row";
import { formatCurrency } from "../../utils/helpers";
import { useUser } from "../authentication/useUser";

const StyledPendingCard = styled(DashboardBox)`
  grid-column: 3 / span 2;
`;

const MetricsStrip = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1.2rem;
`;

const MiniMetric = styled.div`
  display: flex;
  align-items: center;
  gap: 1.2rem;
  padding: 1.2rem 1.4rem;
  border-radius: var(--border-radius-sm);
  border: 1px solid var(--color-grey-200);
  background-color: var(--color-grey-50);

  & svg {
    width: 2.2rem;
    height: 2.2rem;
    flex-shrink: 0;
    color: var(--color-${(props) => props.$tone || "brand"}-700);
  }
`;

const MetricLabel = styled.div`
  font-size: 1.15rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--color-grey-500);
  font-weight: 600;
`;

const MetricValue = styled.div`
  font-family: var(--font-mono);
  font-size: 1.55rem;
  font-weight: 700;
  color: var(--color-grey-800);
`;

const MetricSub = styled.div`
  font-size: 1.2rem;
  color: var(--color-grey-500);
`;

const NotesList = styled.ul`
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-height: 24rem;
  overflow-y: auto;
`;

const NoteItem = styled(Link)`
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding: 1.1rem 1.4rem;
  border-radius: var(--border-radius-sm);
  border: 1px solid var(--color-grey-200);
  background-color: var(--color-grey-0);
  transition: border-color 0.2s ease, background-color 0.2s ease;

  &:hover {
    border-color: var(--color-brand-500);
    background-color: var(--color-grey-50);
  }
`;

const NoteHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.8rem;
  font-size: 1.35rem;
  font-weight: 600;
  color: var(--color-grey-800);
`;

const NoteText = styled.p`
  font-size: 1.3rem;
  color: var(--color-grey-600);
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;

  & svg {
    width: 1.6rem;
    height: 1.6rem;
    flex-shrink: 0;
    margin-top: 0.2rem;
    color: var(--color-brand-600);
  }
`;

const EmptyNotes = styled.p`
  font-size: 1.4rem;
  color: var(--color-grey-500);
  text-align: center;
  padding: 2.4rem 0;
`;

export default function PendingAndNotesCard({ overview }) {
  const { hasPermission } = useUser();
  const canViewRevenue = hasPermission("dashboard:revenue");
  const canViewBookings = hasPermission("bookings:view");

  const {
    unpaidCount = 0,
    unpaidAmount = 0,
    breakfastGuestsToday = 0,
    specialRequests = [],
  } = overview || {};

  return (
    <StyledPendingCard>
      <Row type="horizontal">
        <Heading as="h2">Operations &amp; Guest Notes</Heading>
        {canViewRevenue && (
          <Tag type={unpaidCount > 0 ? "yellow" : "green"}>
            {unpaidCount} Pending Pay
          </Tag>
        )}
      </Row>

      <MetricsStrip>
        {canViewRevenue && (
          <MiniMetric $tone="yellow">
            <HiOutlineBanknotes />
            <div>
              <MetricLabel>Unpaid Balance</MetricLabel>
              <MetricValue>{formatCurrency(unpaidAmount)}</MetricValue>
              <MetricSub>{unpaidCount} active bookings unpaid</MetricSub>
            </div>
          </MiniMetric>
        )}

        <MiniMetric $tone="green">
          <HiOutlineSparkles />
          <div>
            <MetricLabel>Breakfasts Today</MetricLabel>
            <MetricValue>{breakfastGuestsToday} guests</MetricValue>
            <MetricSub>Checked-in with breakfast</MetricSub>
          </div>
        </MiniMetric>
      </MetricsStrip>

      {specialRequests.length > 0 ? (
        <NotesList>
          {specialRequests.map((item) => (
            <NoteItem
              key={item.id}
              to={canViewBookings ? `/bookings/${item.id}` : "/cabins"}
            >
              <NoteHeader>
                <span>
                  Cabin {item.Cabins?.name ?? "-"} &bull; {item.Guests?.fullName ?? "Guest"}
                </span>
                <Tag type={item.status === "checked-in" ? "green" : "blue"}>
                  {item.status.replace("-", " ")}
                </Tag>
              </NoteHeader>
              <NoteText>
                <HiOutlineChatBubbleBottomCenterText />
                <span>{item.observations}</span>
              </NoteText>
            </NoteItem>
          ))}
        </NotesList>
      ) : (
        <EmptyNotes>No special guest notes for active stays.</EmptyNotes>
      )}
    </StyledPendingCard>
  );
}
