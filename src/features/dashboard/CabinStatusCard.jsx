import styled from "styled-components";
import { Link } from "react-router-dom";
import DashboardBox from "./DashboardBox";
import Heading from "../../ui/Heading";
import Tag from "../../ui/Tag";
import Row from "../../ui/Row";
import { formatCurrency } from "../../utils/helpers";
import { useUser } from "../authentication/useUser";

const StyledCabinStatusCard = styled(DashboardBox)`
  grid-column: 1 / span 2;
`;

const SummaryChips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.8rem;
`;

const CabinGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.2rem;

  @media (max-width: 768px) {
    grid-template-columns: 1fr;
  }
`;

const CabinTile = styled(Link)`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 1.2rem 1.4rem;
  border-radius: var(--border-radius-sm);
  border: 1px solid var(--color-grey-200);
  background-color: var(--color-grey-50);
  transition: transform 0.15s ease, border-color 0.2s ease, box-shadow 0.2s ease;

  &:hover {
    transform: translateY(-1px);
    border-color: var(--color-brand-500);
    box-shadow: var(--shadow-sm);
  }
`;

const TileTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.8rem;
`;

const CabinName = styled.span`
  font-family: var(--font-display);
  font-size: 1.8rem;
  font-weight: 600;
  color: var(--color-grey-800);
`;

const TileSub = styled.span`
  font-size: 1.25rem;
  color: var(--color-grey-500);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const stateTagMap = {
  occupied: { type: "green", label: "Occupied" },
  arriving: { type: "blue", label: "Arriving" },
  available: { type: "silver", label: "Available" },
};

export default function CabinStatusCard({ overview }) {
  const { hasPermission } = useUser();
  const canViewBookings = hasPermission("bookings:view");
  const {
    cabinBoard = [],
    occupiedCount = 0,
    availableCount = 0,
    arrivingTodayCount = 0,
  } = overview || {};

  return (
    <StyledCabinStatusCard>
      <Row type="horizontal">
        <Heading as="h2">Live Cabin Status</Heading>
        <SummaryChips>
          <Tag type="green">{occupiedCount} Occupied</Tag>
          {arrivingTodayCount > 0 && (
            <Tag type="blue">{arrivingTodayCount} Arriving</Tag>
          )}
          <Tag type="silver">{availableCount} Available</Tag>
        </SummaryChips>
      </Row>

      <CabinGrid>
        {cabinBoard.map((cabin) => {
          const badge = stateTagMap[cabin.state] ?? stateTagMap.available;
          const nightlyRate = (cabin.regularPrice ?? 0) - (cabin.discount ?? 0);
          const to =
            canViewBookings && cabin.bookingId
              ? `/bookings/${cabin.bookingId}`
              : "/cabins";

          return (
            <CabinTile key={cabin.id} to={to}>
              <TileTop>
                <CabinName>Cabin {cabin.name}</CabinName>
                <Tag type={badge.type}>{badge.label}</Tag>
              </TileTop>
              <TileSub>
                {cabin.guestName
                  ? `Guest: ${cabin.guestName}`
                  : `Up to ${cabin.maxCapacity} guests • ${formatCurrency(nightlyRate)}/night`}
              </TileSub>
            </CabinTile>
          );
        })}
      </CabinGrid>
    </StyledCabinStatusCard>
  );
}
