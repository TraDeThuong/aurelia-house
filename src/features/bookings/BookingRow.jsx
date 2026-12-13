import styled from "styled-components";
import { format, isToday } from "date-fns";

import Tag from "../../ui/Tag";
import Table from "../../ui/Table";
import Menus from "../../ui/Menus";
import Modal from "../../ui/Modal";
import ConfirmDelete from "../../ui/ConfirmDelete";

import { formatCurrency, formatDistanceFromNow } from "../../utils/helpers";
import { useNavigate } from "react-router-dom";

import {
  HiArrowDownOnSquare,
  HiArrowUpOnSquare,
  HiOutlineChatBubbleBottomCenterText,
  HiOutlineNoSymbol,
  HiTrash,
  HiXCircle,
} from "react-icons/hi2";

import { useCheckout } from "../check-in-out/useCheckout";
import { useCancelBooking } from "./useCancelBooking";
import { useDeleteBooking } from "./useDeleteBooking";
import { useUser } from "../authentication/useUser";

import { differenceInDays } from "date-fns";

const Cabin = styled.div`
  font-size: 1.6rem;
  font-weight: 600;
  color: var(--color-grey-600);
  font-family: "Sono";
`;

const Stacked = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.2rem;

  & span:first-child {
    font-weight: 500;
  }

  & span:last-child {
    color: var(--color-grey-500);
    font-size: 1.2rem;
  }
`;

const MetaLine = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  color: var(--color-grey-500);
  font-size: 1.2rem;

  & svg {
    width: 1.4rem;
    height: 1.4rem;
    color: var(--color-brand-600);
  }
`;

const Amount = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  font-family: "Sono";
  font-weight: 500;

  & span:last-child {
    font-family: var(--font-sans);
    font-size: 1.15rem;
    font-weight: 400;
    color: var(--color-grey-500);
  }
`;

function BookingRow({ booking = {} }) {
  const {
    id: bookingId,
    bookingCode,
    source,
    startDate,
    endDate,
    numNights,
    numGuests,
    extrasPrice,
    totalPrice,
    status,
    isPaid,
    hasBreakFast,
    observations,
    Guests,
    Cabins,
  } = booking;

  const navigate = useNavigate();
  const { hasPermission } = useUser();
  const canDelete = hasPermission("bookings:delete");

  const { checkout, isCheckingOut } = useCheckout();
  const { cancelBooking, isCancelling } = useCancelBooking();
  const { isDeleting, deleteBooking } = useDeleteBooking();

  // ----------------------------
  // SAFE DATA (FIXED PART)
  // ----------------------------

  const guestName = Guests?.fullName ?? "No guest";
  const email = Guests?.email ?? "";

  const cabinName = Cabins?.name ?? "No cabin";

  const start = startDate ? new Date(startDate) : null;
  const end = endDate ? new Date(endDate) : null;

  const safeNumNights =
    numNights ??
    (start && end ? differenceInDays(end, start) : 0);

  const safeTotalPrice = totalPrice ?? 0;

  const formattedStatus = status
    ? status.replace("-", " ")
    : "unknown";

  const formattedStartDate = start
    ? format(start, "MMM dd yyyy")
    : "No date";

  const formattedEndDate = end
    ? format(end, "MMM dd yyyy")
    : "No date";

  const statusToTagName = {
    unconfirmed: "blue",
    "checked-in": "green",
    "checked-out": "silver",
    cancelled: "red",
  };

  return (
    <Table.Row>
      {/* CABIN */}
      <Cabin>{cabinName}</Cabin>

      {/* GUEST */}
      <Stacked>
        <span>
          {guestName}
          {source === "GUEST_PORTAL" && bookingCode && (
            <small
              style={{
                marginLeft: "0.6rem",
                fontFamily: "var(--font-mono)",
                fontSize: "1.1rem",
                color: "var(--color-brand-700)",
              }}
            >
              {bookingCode}
            </small>
          )}
        </span>
        <span>{email}</span>
        <MetaLine>
          {numGuests ?? 1} {(numGuests ?? 1) > 1 ? "guests" : "guest"}
          {hasBreakFast && " • Breakfast"}
          {observations?.trim() && (
            <span title={observations} style={{ display: "inline-flex", alignItems: "center" }}>
              <HiOutlineChatBubbleBottomCenterText />
            </span>
          )}
        </MetaLine>
      </Stacked>

      {/* DATE */}
      <Stacked>
        <span>
          {startDate
            ? isToday(start)
              ? "Today"
              : formatDistanceFromNow(startDate)
            : "No date"}{" "}
          &rarr; {safeNumNights || "-"} night stay
        </span>

        <span>
          {formattedStartDate} — {formattedEndDate}
        </span>
      </Stacked>

      {/* STATUS */}
      <Tag type={statusToTagName[status] ?? "silver"}>
        {formattedStatus}
      </Tag>

      {/* PAYMENT */}
      <Tag type={isPaid ? "green" : "yellow"}>
        {isPaid ? "Paid" : "Unpaid"}
      </Tag>

      {/* PRICE */}
      <Amount>
        <span>{formatCurrency(safeTotalPrice)}</span>
        {extrasPrice > 0 && (
          <span>incl. {formatCurrency(extrasPrice)} extras</span>
        )}
      </Amount>

      {/* ACTIONS */}
      <Modal>
        <Menus.Menu>
          <Menus.Toggle id={bookingId} />

          <Menus.List id={bookingId}>
            <Menus.Button
              icon={<HiXCircle />}
              onClick={() => navigate(`/bookings/${bookingId}`)}
            >
              See Details
            </Menus.Button>

            {status === "unconfirmed" && (
              <Menus.Button
                icon={<HiArrowDownOnSquare />}
                onClick={() => navigate(`/checkin/${bookingId}`)}
              >
                Check in
              </Menus.Button>
            )}

            {status === "unconfirmed" && hasPermission("bookings:mutate") && (
              <Menus.Button
                icon={<HiOutlineNoSymbol />}
                onClick={() => cancelBooking(bookingId)}
                disabled={isCancelling}
              >
                Cancel booking
              </Menus.Button>
            )}

            {status === "checked-in" && (
              <Menus.Button
                icon={<HiArrowUpOnSquare />}
                onClick={() => checkout(bookingId)}
                disabled={isCheckingOut}
              >
                Check out
              </Menus.Button>
            )}

            {canDelete && (
              <Modal.Open opens="delete">
                <Menus.Button icon={<HiTrash />}>
                  Delete
                </Menus.Button>
              </Modal.Open>
            )}
          </Menus.List>

          <Modal.Window name="delete">
            <ConfirmDelete
              resourceName="bookings"
              disabled={isDeleting}
              onConfirm={() => deleteBooking(bookingId)}
            />
          </Modal.Window>
        </Menus.Menu>
      </Modal>
    </Table.Row>
  );
}

export default BookingRow;