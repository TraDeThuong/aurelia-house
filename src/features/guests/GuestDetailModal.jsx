import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import styled from "styled-components";
import { getGuestById } from "../../services/apiGuests";
import Heading from "../../ui/Heading";
import Spinner from "../../ui/Spinner";
import Tag from "../../ui/Tag";
import { Flag } from "../../ui/Flag";
import { formatCurrency } from "../../utils/helpers";

const Container = styled.div`
  width: min(64rem, 85vw);
  display: flex;
  flex-direction: column;
  gap: 2rem;
`;

const ProfileHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.6rem;
  flex-wrap: wrap;
  padding-bottom: 1.6rem;
  border-bottom: 1px solid var(--color-grey-200);
`;

const MetaGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.2rem;

  @media (max-width: 600px) {
    grid-template-columns: 1fr;
  }
`;

const MetaCard = styled.div`
  padding: 1.2rem 1.4rem;
  border-radius: var(--border-radius-sm);
  border: 1px solid var(--color-grey-200);
  background-color: var(--color-grey-50);
  display: flex;
  flex-direction: column;
  gap: 0.3rem;

  & span:first-child {
    font-size: 1.1rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--color-grey-500);
    font-weight: 600;
  }

  & span:last-child {
    font-size: 1.4rem;
    font-weight: 600;
    color: var(--color-grey-800);
    display: flex;
    align-items: center;
    gap: 0.8rem;
  }
`;

const BookingList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-height: 28rem;
  overflow-y: auto;
`;

const BookingItem = styled(Link)`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.2rem;
  padding: 1.2rem 1.4rem;
  border-radius: var(--border-radius-sm);
  border: 1px solid var(--color-grey-200);
  background-color: var(--color-grey-0);

  &:hover {
    border-color: var(--color-brand-500);
    background-color: var(--color-grey-50);
  }
`;

const statusTagMap = {
  unconfirmed: "blue",
  "checked-in": "green",
  "checked-out": "silver",
};

export default function GuestDetailModal({ guestId }) {
  const { data: guest, isLoading } = useQuery({
    queryKey: ["guest", guestId],
    queryFn: () => getGuestById(guestId),
    enabled: Boolean(guestId),
  });

  if (isLoading) return <Spinner />;
  if (!guest) return <p>Guest details unavailable.</p>;

  const bookings = guest.bookings || [];
  const totalSpent = bookings.reduce((sum, b) => sum + (b.totalPrice ?? 0), 0);

  return (
    <Container>
      <ProfileHeader>
        <div>
          <Heading as="h2">{guest.fullName}</Heading>
          <p style={{ color: "var(--color-grey-500)", fontSize: "1.35rem" }}>
            {guest.email}
          </p>
        </div>
        <Tag type="indigo">
          {bookings.length} {bookings.length === 1 ? "stay" : "stays"} •{" "}
          {formatCurrency(totalSpent)}
        </Tag>
      </ProfileHeader>

      <MetaGrid>
        <MetaCard>
          <span>Nationality</span>
          <span>
            {guest.countryFlag && (
              <Flag src={guest.countryFlag} alt={guest.nationality} />
            )}
            {guest.nationality || "-"}
          </span>
        </MetaCard>
        <MetaCard>
          <span>National ID / CCCD</span>
          <span style={{ fontFamily: "var(--font-mono)" }}>
            {guest.nationalID || "-"}
          </span>
        </MetaCard>
        <MetaCard>
          <span>Registered Since</span>
          <span>
            {guest.created_at
              ? format(new Date(guest.created_at), "dd/MM/yyyy")
              : "-"}
          </span>
        </MetaCard>
      </MetaGrid>

      <div>
        <Heading as="h3" style={{ marginBottom: "1rem" }}>
          Booking History
        </Heading>
        {bookings.length ? (
          <BookingList>
            {bookings.map((b) => (
              <BookingItem key={b.id} to={`/bookings/${b.id}`}>
                <div>
                  <div style={{ fontWeight: 600 }}>
                    Cabin {b.Cabins?.name ?? "-"} • {b.numNights} nights
                  </div>
                  <div style={{ fontSize: "1.2rem", color: "var(--color-grey-500)" }}>
                    {format(new Date(b.startDate), "dd/MM/yyyy")} —{" "}
                    {format(new Date(b.endDate), "dd/MM/yyyy")}
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
                  <Tag type={statusTagMap[b.status] ?? "silver"}>
                    {b.status.replace("-", " ")}
                  </Tag>
                  <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>
                    {formatCurrency(b.totalPrice)}
                  </span>
                </div>
              </BookingItem>
            ))}
          </BookingList>
        ) : (
          <p style={{ color: "var(--color-grey-500)" }}>
            No bookings recorded for this guest yet.
          </p>
        )}
      </div>
    </Container>
  );
}
