import styled from "styled-components";
import { format, isToday } from "date-fns";
import {
  HiOutlineChatBubbleBottomCenterText,
  HiOutlineCheckCircle,
  HiOutlineCurrencyDollar,
  HiOutlineHomeModern,
} from "react-icons/hi2";

import DataItem from "../../ui/DataItem";
import { Flag } from "../../ui/Flag";

import { formatDistanceFromNow, formatCurrency } from "../../utils/helpers";

const StyledBookingDataBox = styled.section`
  background-color: var(--color-grey-0);
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-md);
  box-shadow: var(--shadow-sm);
  overflow: hidden;
`;

const Header = styled.header`
  background: linear-gradient(135deg, #30271f 0%, #4a3b2e 100%);
  border-bottom: 1px solid var(--color-brand-500);
  padding: 2.2rem 4rem;
  color: #f5f0e8;
  font-size: 1.6rem;
  font-weight: 500;
  display: flex;
  align-items: center;
  justify-content: space-between;

  svg {
    height: 3rem;
    width: 3rem;
    color: #c9ae8d;
  }

  & div:first-child {
    display: flex;
    align-items: center;
    gap: 1.6rem;
    font-family: var(--font-display);
    font-weight: 600;
    font-size: 2.3rem;
  }

  & span {
    color: #c9ae8d;
    margin-left: 4px;
  }
`;

const Section = styled.section`
  padding: 3.2rem 4rem 1.6rem;
`;

const Guest = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 1.2rem;
  margin-bottom: 2rem;
  color: var(--color-grey-500);

  & p:first-of-type {
    font-weight: 600;
    color: var(--color-grey-800);
  }
`;

const Price = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1.8rem 3.2rem;
  border-radius: var(--border-radius-sm);
  margin-top: 2.4rem;
  border: 1px solid rgba(119, 98, 77, 0.15);

  background-color: ${(props) =>
    props.$isPaid ? "var(--color-green-100)" : "var(--color-yellow-100)"};
  color: ${(props) =>
    props.$isPaid ? "var(--color-green-700)" : "var(--color-yellow-700)"};

  & p:last-child {
    text-transform: uppercase;
    letter-spacing: 0.06em;
    font-size: 1.25rem;
    font-weight: 700;
  }

  svg {
    height: 2.4rem;
    width: 2.4rem;
    color: currentColor !important;
  }
`;

const Footer = styled.footer`
  padding: 1.6rem 4rem 2.2rem;
  font-size: 1.25rem;
  color: var(--color-grey-500);
  text-align: right;
`;

function BookingDataBox({ booking }) {
  const {
    bookingCode,
    source,
    created_at,
    startDate,
    endDate,
    numNights,
    numGuests,
    cabinPrice,
    extrasPrice,
    taxAmount = 0,
    paidAmount = 0,
    totalPrice,
    hasBreakFast,
    observations,
    isPaid,
    payments = [],
    Guests,
    Cabins,
  } = booking;

  const {
    fullName: guestName,
    email,
    country,
    countryFlag,
    nationalID,
  } = Guests || {};

  const { name: cabinName } = Cabins || {};

  return (
    <StyledBookingDataBox>
      <Header>
        <div>
          <HiOutlineHomeModern />
          <p>
            {numNights} nights in Cabin <span>{cabinName}</span>
          </p>
        </div>

        <p>
          {startDate ? format(new Date(startDate), "EEE, MMM dd yyyy") : "..."} (
          {startDate &&
            (isToday(new Date(startDate))
              ? "Today"
              : formatDistanceFromNow(startDate))}
          ) &mdash;{" "}
          {endDate ? format(new Date(endDate), "EEE, MMM dd yyyy") : "..."}
        </p>
      </Header>

      <Section>
        <Guest>
          {countryFlag && <Flag src={countryFlag} alt={`Flag of ${country}`} />}
          <p>
            {guestName} {numGuests > 1 ? `+ ${numGuests - 1} guests` : ""}
          </p>
          <span>&bull;</span>
          <p>{email}</p>
          <span>&bull;</span>
          <p>National ID {nationalID}</p>
        </Guest>

        {observations && (
          <DataItem
            icon={<HiOutlineChatBubbleBottomCenterText />}
            label="Observations"
          >
            {observations}
          </DataItem>
        )}

        <DataItem icon={<HiOutlineCheckCircle />} label="Breakfast included?">
          {hasBreakFast ? "Yes" : "No"}
        </DataItem>

        {bookingCode && (
          <DataItem icon={<HiOutlineHomeModern />} label="Reservation code">
            <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>
              {bookingCode}
            </span>
            {source === "GUEST_PORTAL" ? " (Guest Portal)" : ""}
          </DataItem>
        )}

        <Price $isPaid={isPaid}>
          <DataItem icon={<HiOutlineCurrencyDollar />} label="Total price">
            {formatCurrency(totalPrice)}
            {` (${formatCurrency(cabinPrice)} cabin`}
            {hasBreakFast && ` + ${formatCurrency(extrasPrice)} breakfast`}
            {taxAmount > 0 && ` + ${formatCurrency(taxAmount)} tax`}
            {")"}
          </DataItem>

          <p>
            {isPaid
              ? paidAmount > 0 && paidAmount < totalPrice
                ? `Deposit Paid (${formatCurrency(paidAmount)})`
                : "Paid"
              : "Will pay at property"}
          </p>
        </Price>

        {payments.length > 0 && (
          <div style={{ marginTop: "1.6rem", fontSize: "1.3rem", color: "var(--color-grey-500)" }}>
            Latest payment order:{" "}
            <strong style={{ fontFamily: "var(--font-mono)", color: "var(--color-grey-700)" }}>
              {payments[0].orderCode}
            </strong>{" "}
            • {payments[0].provider} • {payments[0].status} ({formatCurrency(payments[0].amount)})
          </div>
        )}
      </Section>

      <Footer>
        <p>
          Booked{" "}
          {created_at
            ? format(new Date(created_at), "EEE, MMM dd yyyy, p")
            : "Date unknown"}
        </p>
      </Footer>
    </StyledBookingDataBox>
  );
}

export default BookingDataBox;
