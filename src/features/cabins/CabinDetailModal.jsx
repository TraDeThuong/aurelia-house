import styled from "styled-components";
import Heading from "../../ui/Heading";
import Tag from "../../ui/Tag";
import { formatCurrency } from "../../utils/helpers";

const Container = styled.div`
  width: min(64rem, 85vw);
  display: flex;
  flex-direction: column;
  gap: 2rem;
`;

const Cover = styled.img`
  width: 100%;
  height: 26rem;
  object-fit: cover;
  border-radius: var(--border-radius-md);
  border: 1px solid var(--color-grey-200);
`;

const HeaderRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.2rem;
  flex-wrap: wrap;
`;

const Description = styled.p`
  font-size: 1.45rem;
  line-height: 1.65;
  color: var(--color-grey-600);
`;

const InfoGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.2rem;

  @media (max-width: 560px) {
    grid-template-columns: 1fr;
  }
`;

const InfoBox = styled.div`
  padding: 1.2rem 1.4rem;
  border-radius: var(--border-radius-sm);
  border: 1px solid var(--color-grey-200);
  background-color: var(--color-grey-50);
  display: flex;
  flex-direction: column;
  gap: 0.3rem;

  & span:first-child {
    font-size: 1.15rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--color-grey-500);
    font-weight: 600;
  }

  & span:last-child {
    font-family: var(--font-mono);
    font-size: 1.5rem;
    font-weight: 600;
    color: var(--color-grey-800);
  }
`;

export default function CabinDetailModal({ cabin }) {
  const {
    name,
    maxCapacity,
    regularPrice,
    discount = 0,
    image,
    description,
    isOccupiedNow,
    currentGuestName,
    bookingsCount = 0,
    totalRevenue = 0,
    upcomingCount = 0,
  } = cabin;

  const finalPrice = (regularPrice ?? 0) - discount;

  return (
    <Container>
      <Cover src={image} alt={`Cabin ${name}`} />

      <HeaderRow>
        <Heading as="h2">Cabin {name}</Heading>
        <Tag type={isOccupiedNow ? "green" : "silver"}>
          {isOccupiedNow
            ? `Occupied${currentGuestName ? ` • ${currentGuestName}` : ""}`
            : "Available"}
        </Tag>
      </HeaderRow>

      <Description>
        {description || "No description provided for this cabin."}
      </Description>

      <InfoGrid>
        <InfoBox>
          <span>Max Capacity</span>
          <span>Up to {maxCapacity} guests</span>
        </InfoBox>

        <InfoBox>
          <span>Nightly Rate</span>
          <span>
            {formatCurrency(finalPrice)}
            {discount > 0 ? ` (Save ${formatCurrency(discount)})` : ""}
          </span>
        </InfoBox>

        <InfoBox>
          <span>Bookings History</span>
          <span>
            {bookingsCount} total ({upcomingCount} upcoming)
          </span>
        </InfoBox>

        <InfoBox>
          <span>Cumulative Revenue</span>
          <span>{formatCurrency(totalRevenue)}</span>
        </InfoBox>
      </InfoGrid>
    </Container>
  );
}
