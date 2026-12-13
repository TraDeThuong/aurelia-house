import { differenceInDays, isPast, isSameDay } from "date-fns";
import { DayPicker } from "react-day-picker";
import "react-day-picker/dist/style.css";
import styled from "styled-components";
import { useReservation } from "../../context/ReservationContext";
import { useEffect } from "react";
import { formatCurrency } from "../../utils/helpers";

const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1.6rem;
  background-color: var(--color-grey-50);
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-md);
  padding: 1.6rem 2rem;

  .rdp-root {
    --rdp-accent-color: var(--color-brand-600);
    --rdp-accent-background-color: var(--color-brand-100);
    --rdp-day-height: 3.6rem;
    --rdp-day-width: 3.6rem;
    font-size: 1.35rem;
  }
`;

const PriceBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 1.2rem;
  padding: 1.4rem 2rem;
  border-radius: var(--border-radius-sm);
  background-color: var(--color-grey-100);
  border: 1px solid var(--color-grey-200);
  color: var(--color-grey-800);
`;

const PriceDetails = styled.div`
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 1.8rem;
`;

const NightRate = styled.p`
  display: flex;
  align-items: baseline;
  gap: 0.6rem;
  font-size: 1.4rem;
`;

const CurrentPrice = styled.span`
  font-family: var(--font-display);
  font-size: 2.4rem;
  font-weight: 700;
  color: var(--color-grey-900);
`;

const OldPrice = styled.span`
  text-decoration: line-through;
  color: var(--color-grey-500);
  font-size: 1.4rem;
`;

const NightsBadge = styled.span`
  background-color: var(--color-brand-600);
  color: var(--color-brand-50);
  padding: 0.3rem 1rem;
  border-radius: var(--border-radius-sm);
  font-weight: 600;
  font-size: 1.35rem;
`;

const TotalLabel = styled.span`
  font-size: 1.2rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--color-grey-500);
  margin-right: 0.6rem;
`;

const TotalValue = styled.span`
  font-family: var(--font-mono);
  font-size: 1.8rem;
  font-weight: 700;
  color: var(--color-brand-700);
`;

const ClearButton = styled.button`
  background: var(--color-grey-0);
  border: 1px solid var(--color-grey-300);
  border-radius: var(--border-radius-sm);
  padding: 0.6rem 1.4rem;
  font-size: 1.3rem;
  font-weight: 600;
  color: var(--color-grey-700);

  &:hover {
    background-color: var(--color-grey-200);
  }
`;

function DateSelector({ settings, cabin, bookedDates, setValue }) {
  const { range, setRange, resetRange } = useReservation();

  const bookedDateObjects = bookedDates.map((date) => new Date(date));
  const displayRange = range;
  const { regularPrice = 0, discount = 0 } = cabin || {};

  const numNights =
    displayRange?.from && displayRange?.to
      ? Math.max(1, differenceInDays(displayRange.to, displayRange.from))
      : 0;

  const cabinPrice = numNights * (regularPrice - discount);

  const minBookingLength = settings?.minBookingLength ?? 1;
  const maxBookingLength =
    settings?.maxBookingLeng ?? settings?.maxBookingLength ?? 30;

  useEffect(() => {
    if (range?.from && range?.to) {
      setValue("startDate", range.from.toISOString(), {
        shouldValidate: true,
        shouldDirty: true,
      });
      setValue("endDate", range.to.toISOString(), {
        shouldValidate: true,
        shouldDirty: true,
      });
    } else {
      setValue("startDate", undefined);
      setValue("endDate", undefined);
    }
  }, [range, setValue]);

  return (
    <Wrapper>
      <DayPicker
        mode="range"
        selected={displayRange}
        onSelect={(selectedRange) => {
          if (!selectedRange?.from) {
            setRange(null);
            return;
          }
          setRange(selectedRange);
        }}
        min={minBookingLength}
        max={maxBookingLength}
        fromMonth={new Date()}
        fromDate={new Date()}
        toYear={new Date().getFullYear() + 5}
        captionLayout="dropdown"
        numberOfMonths={2}
        disabled={(curDate) =>
          isPast(curDate) ||
          bookedDateObjects.some((date) => isSameDay(date, curDate))
        }
      />

      <PriceBar>
        <PriceDetails>
          <NightRate>
            {discount > 0 ? (
              <>
                <CurrentPrice>
                  {formatCurrency(regularPrice - discount)}
                </CurrentPrice>
                <OldPrice>{formatCurrency(regularPrice)}</OldPrice>
              </>
            ) : (
              <CurrentPrice>{formatCurrency(regularPrice)}</CurrentPrice>
            )}
            <span>/ night</span>
          </NightRate>

          {numNights > 0 && (
            <>
              <NightsBadge>&times; {numNights} nights</NightsBadge>
              <p>
                <TotalLabel>Total</TotalLabel>
                <TotalValue>{formatCurrency(cabinPrice)}</TotalValue>
              </p>
            </>
          )}
        </PriceDetails>

        {(range?.from || range?.to) && (
          <ClearButton
            type="button"
            onClick={() => {
              resetRange();
              setValue("startDate", undefined);
              setValue("endDate", undefined);
            }}
          >
            Clear dates
          </ClearButton>
        )}
      </PriceBar>
    </Wrapper>
  );
}

export default DateSelector;
