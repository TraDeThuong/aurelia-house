import { useState } from "react";
import styled from "styled-components";
import BookingDataBox from "../../features/bookings/BookingDataBox";

import Row from "../../ui/Row";
import Heading from "../../ui/Heading";
import ButtonGroup from "../../ui/ButtonGroup";
import Button from "../../ui/Button";
import ButtonText from "../../ui/ButtonText";
import Spinner from "../../ui/Spinner";
import Checkbox from "../../ui/Checkbox";

import { useMoveBack } from "../../hooks/useMoveBack";
import { useBooking } from "../bookings/useBooking";
import { formatCurrency } from "../../utils/helpers";
import { useCheckin } from "./useCheckin";
import { useSettings } from "../settings/useSettings";

const Box = styled.div`
  background-color: var(--color-grey-0);
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-md);
  padding: 2.4rem 4rem;
`;

function CheckinBooking() {
  const moveBack = useMoveBack();
  const [confirmPaidOverride, setConfirmPaidOverride] = useState(null);
  const [addBreakfast, setAddBreakfast] = useState(false);

  const { booking, isLoading } = useBooking();
  const { checkin, isCheckingIn } = useCheckin();
  const { settings, isLoading: isLoadingSettings } = useSettings();

  if (isLoading || isLoadingSettings) return <Spinner />;

  const {
    id: bookingId,
    Guests,
    totalPrice = 0,
    paidAmount = 0,
    numGuests = 1,
    hasBreakFast,
    numNights = 1,
  } = booking || {};

  const optionalBreakfastPrice =
    Number(settings?.breakfastPrice ?? 0) * numNights * numGuests;
  const effectiveTotal = addBreakfast
    ? totalPrice + optionalBreakfastPrice
    : totalPrice;
  const alreadySettled = booking?.isPaid
    ? paidAmount > 0
      ? paidAmount
      : totalPrice
    : 0;
  const remainingDue = Math.max(0, effectiveTotal - alreadySettled);

  const confirmPaid =
    confirmPaidOverride ?? (Boolean(booking?.isPaid) && remainingDue === 0);

  function handleCheckin() {
    if (!confirmPaid) return;
    if (addBreakfast) {
      checkin({
        bookingId,
        breakfast: {
          hasBreakFast: true,
          extrasPrice: optionalBreakfastPrice,
          totalPrice: totalPrice + optionalBreakfastPrice,
        },
      });
    } else {
      checkin({ bookingId, breakfast: {} });
    }
  }

  return (
    <>
      <Row type="horizontal">
        <Heading as="h1">Check in booking #{bookingId}</Heading>
        <ButtonText onClick={moveBack}>&larr; Back</ButtonText>
      </Row>

      <BookingDataBox booking={booking} />

      {!hasBreakFast && (
        <Box>
          <Checkbox
            checked={addBreakfast}
            onChange={() => {
              setAddBreakfast((add) => !add);
              setConfirmPaidOverride(false);
            }}
            id="breakfast"
          >
            Want to add breakfast for {formatCurrency(optionalBreakfastPrice)}?
          </Checkbox>
        </Box>
      )}

      <Box>
        <Checkbox
          id="confirm-paid"
          checked={confirmPaid}
          onChange={() =>
            setConfirmPaidOverride((confirm) => !(confirm ?? remainingDue === 0))
          }
          disabled={(remainingDue === 0 && Boolean(booking?.isPaid)) || isCheckingIn}
        >
          {remainingDue === 0 && booking?.isPaid
            ? `${Guests?.fullName} has already paid the full amount of ${formatCurrency(effectiveTotal)}.`
            : alreadySettled > 0
              ? `I confirm ${Guests?.fullName} has settled the remaining balance of ${formatCurrency(remainingDue)} (${formatCurrency(effectiveTotal)} total - ${formatCurrency(alreadySettled)} deposit paid).`
              : `I confirm that ${Guests?.fullName} has paid the total amount of ${formatCurrency(effectiveTotal)}${
                  addBreakfast
                    ? ` (${formatCurrency(totalPrice)} + ${formatCurrency(optionalBreakfastPrice)} breakfast)`
                    : ""
                }.`}
        </Checkbox>
      </Box>

      <ButtonGroup>
        <Button onClick={handleCheckin} disabled={!confirmPaid || isCheckingIn}>
          Check in booking #{bookingId}
        </Button>
        <Button variation="secondary" onClick={moveBack}>
          Back
        </Button>
      </ButtonGroup>
    </>
  );
}

export default CheckinBooking;
