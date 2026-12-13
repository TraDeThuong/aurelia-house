import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { eachDayOfInterval, isBefore, isSameDay, startOfDay, subDays } from "date-fns";
import { DayPicker } from "react-day-picker";
import "react-day-picker/dist/style.css";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import styled from "styled-components";
import * as countriesLib from "i18n-iso-countries";
import en from "i18n-iso-countries/langs/en.json";
import {
  HiArrowLeft,
  HiOutlineClock,
  HiOutlineShieldCheck,
  HiOutlineSparkles,
  HiOutlineUsers,
} from "react-icons/hi2";
import {
  createPublicBooking,
  getPublicBookedDates,
  getPublicPortalInfo,
  getPublicQuote,
} from "../services/apiPublic";
import { formatCurrency } from "../utils/helpers";
import Button from "../ui/Button";
import Spinner from "../ui/Spinner";
import Tag from "../ui/Tag";

countriesLib.registerLocale(en);
const countryOptions = Object.entries(
  countriesLib.getNames("en", { select: "official" }),
).map(([code, name]) => ({ code, name }));

const Container = styled.div`
  max-width: 124rem;
  margin: 0 auto;
  padding: 3.2rem 2.8rem 4.8rem;
  display: flex;
  flex-direction: column;
  gap: 2.4rem;
`;

const BackLink = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 0.8rem;
  font-size: 1.4rem;
  font-weight: 600;
  color: var(--color-brand-700);
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: 1.45fr 1fr;
  gap: 2.8rem;
  align-items: start;

  @media (max-width: 960px) {
    grid-template-columns: 1fr;
  }
`;

const Panel = styled.section`
  background-color: var(--color-grey-0);
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-md);
  box-shadow: var(--shadow-sm);
  padding: 2.4rem 2.8rem;
  display: flex;
  flex-direction: column;
  gap: 2rem;
`;

const CabinHero = styled.div`
  display: grid;
  grid-template-columns: 24rem 1fr;
  gap: 2rem;
  align-items: center;

  @media (max-width: 640px) {
    grid-template-columns: 1fr;
  }

  & img {
    width: 100%;
    height: 17rem;
    object-fit: cover;
    border-radius: var(--border-radius-sm);
  }
`;

const CabinHeading = styled.h1`
  font-family: var(--font-display);
  font-size: 3.2rem;
  font-weight: 600;
  color: var(--color-grey-900);
`;

const PickerWrapper = styled.div`
  background-color: var(--color-grey-50);
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-sm);
  padding: 1.6rem;
  overflow-x: auto;

  .rdp-root {
    --rdp-accent-color: var(--color-brand-600);
    --rdp-accent-background-color: var(--color-brand-100);
    --rdp-day-height: 3.6rem;
    --rdp-day-width: 3.6rem;
    font-size: 1.35rem;
  }
`;

const FormGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1.6rem;

  @media (max-width: 640px) {
    grid-template-columns: 1fr;
  }
`;

const Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.6rem;

  &.full {
    grid-column: 1 / -1;
  }

  & label {
    font-size: 1.3rem;
    font-weight: 600;
    color: var(--color-grey-700);
  }

  & input,
  & select,
  & textarea {
    padding: 0.95rem 1.2rem;
    border: 1px solid var(--color-grey-300);
    border-radius: var(--border-radius-sm);
    background-color: var(--color-grey-0);
    color: var(--color-grey-800);
    font-size: 1.4rem;
  }
`;

const FieldError = styled.span`
  font-size: 1.2rem;
  color: var(--color-red-700);
`;

const ToggleBox = styled.label`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.2rem;
  padding: 1.4rem 1.6rem;
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-sm);
  background-color: var(--color-grey-50);
  cursor: pointer;

  & input {
    width: 1.8rem;
    height: 1.8rem;
    accent-color: var(--color-brand-600);
  }
`;

const SummaryCard = styled(Panel)`
  position: sticky;
  top: 9rem;
`;

const PriceRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 1.45rem;
  color: var(--color-grey-600);

  &.total {
    padding-top: 1.2rem;
    border-top: 1px solid var(--color-grey-200);
    font-size: 1.8rem;
    font-weight: 700;
    color: var(--color-grey-900);
  }

  &.deposit {
    padding: 1.2rem 1.4rem;
    border-radius: var(--border-radius-sm);
    background-color: var(--color-brand-100);
    color: var(--color-brand-900);
    font-weight: 700;
  }
`;

const Mono = styled.span`
  font-family: var(--font-mono);
`;

const Notice = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 0.8rem;
  font-size: 1.25rem;
  color: var(--color-grey-500);
  line-height: 1.5;

  & svg {
    width: 1.8rem;
    height: 1.8rem;
    flex-shrink: 0;
    color: var(--color-brand-600);
  }
`;

function toUtcMidnightIso(date) {
  return new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  ).toISOString();
}

export default function GuestBookCabin() {
  const { cabinId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialStart = searchParams.get("startDate");
  const initialEnd = searchParams.get("endDate");
  const initialGuests = searchParams.get("numGuests") || "2";

  const [range, setRange] = useState(() => {
    if (initialStart && initialEnd) {
      const from = new Date(initialStart);
      const to = new Date(initialEnd);
      if (!Number.isNaN(from.getTime()) && !Number.isNaN(to.getTime()) && to > from) {
        return { from, to };
      }
    }
    return undefined;
  });

  const [numGuests, setNumGuests] = useState(Number(initialGuests) || 2);
  const [hasBreakFast, setHasBreakFast] = useState(false);
  const [paymentType, setPaymentType] = useState("DEPOSIT");

  const idempotencyKeyRef = useRef(null);

  useEffect(() => {
    idempotencyKeyRef.current = `guest-book-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }, [cabinId, range?.from, range?.to, numGuests, hasBreakFast, paymentType]);

  const { data: portalData, isLoading: isPortalLoading } = useQuery({
    queryKey: ["public-portal-info"],
    queryFn: getPublicPortalInfo,
  });

  const { data: bookedRanges = [] } = useQuery({
    queryKey: ["public-booked-dates", cabinId],
    queryFn: () => getPublicBookedDates(cabinId),
    enabled: Boolean(cabinId),
  });

  const cabin = portalData?.cabins?.find((c) => String(c.id) === String(cabinId));
  const settings = portalData?.settings || {};

  const occupiedNightDates = useMemo(() => {
    const dates = [];
    for (const item of bookedRanges) {
      const sRaw = new Date(item.startDate);
      const eRaw = new Date(item.endDate);
      const start = new Date(
        sRaw.getUTCFullYear(),
        sRaw.getUTCMonth(),
        sRaw.getUTCDate(),
      );
      const end = new Date(
        eRaw.getUTCFullYear(),
        eRaw.getUTCMonth(),
        eRaw.getUTCDate(),
      );
      const lastOccupiedNight = subDays(end, 1);
      if (lastOccupiedNight >= start) {
        dates.push(...eachDayOfInterval({ start, end: lastOccupiedNight }));
      }
    }
    return dates;
  }, [bookedRanges]);

  const startIso = range?.from ? toUtcMidnightIso(range.from) : null;
  const endIso = range?.to ? toUtcMidnightIso(range.to) : null;

  const {
    data: quote,
    isFetching: isQuoting,
    error: quoteError,
  } = useQuery({
    queryKey: ["public-quote", cabinId, startIso, endIso, numGuests, hasBreakFast],
    queryFn: () =>
      getPublicQuote({
        cabinID: cabinId,
        startDate: startIso,
        endDate: endIso,
        numGuests,
        hasBreakFast,
      }),
    enabled: Boolean(cabin && startIso && endIso && startIso !== endIso),
    retry: false,
  });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    defaultValues: {
      nationality: "VN",
    },
  });

  const { mutate: submitBooking, isPending: isSubmitting } = useMutation({
    mutationFn: (payload) =>
      createPublicBooking(payload, idempotencyKeyRef.current),
    onSuccess: (data) => {
      toast.success("Reservation hold created! Complete payment within 15 minutes.");
      navigate(
        `/stay/lookup/${data.booking.bookingCode}?token=${encodeURIComponent(data.lookupToken)}`,
      );
    },
    onError: (err) => {
      toast.error(err.message);
    },
  });

  if (isPortalLoading) {
    return (
      <Container>
        <Spinner />
      </Container>
    );
  }

  if (!cabin) {
    return (
      <Container>
        <BackLink to="/stay">
          <HiArrowLeft /> Back to residences
        </BackLink>
        <Panel>
          <p>Cabin not found.</p>
        </Panel>
      </Container>
    );
  }

  const maxGuests = Math.min(
    cabin.maxCapacity,
    Number(settings.maxGuestPerBooking ?? cabin.maxCapacity),
  );

  function onSubmit(formValues) {
    if (!startIso || !endIso || startIso === endIso) {
      toast.error("Please select check-in and check-out dates");
      return;
    }

    submitBooking({
      cabinID: Number(cabin.id),
      startDate: startIso,
      endDate: endIso,
      numGuests: Number(numGuests),
      hasBreakFast,
      paymentType,
      fullName: formValues.fullName,
      email: formValues.email,
      nationalID: formValues.nationalID,
      nationality: formValues.nationality,
      observations: formValues.observations || "",
    });
  }

  const todayMidnight = startOfDay(new Date());
  const dueNow = quote
    ? paymentType === "FULL"
      ? quote.totalPrice
      : quote.depositAmount
    : 0;

  return (
    <Container>
      <BackLink to="/stay">
        <HiArrowLeft /> Back to all residences
      </BackLink>

      <Grid>
        <form onSubmit={handleSubmit(onSubmit)} style={{ display: "flex", flexDirection: "column", gap: "2.4rem" }}>
          <Panel>
            <CabinHero>
              <img src={cabin.image} alt={`Cabin ${cabin.name}`} />
              <div>
                <Tag type="indigo">
                  <HiOutlineUsers /> Max {cabin.maxCapacity} guests
                </Tag>
                <CabinHeading>Cabin {cabin.name}</CabinHeading>
                <p style={{ color: "var(--color-grey-500)", marginTop: "0.6rem" }}>
                  {cabin.description}
                </p>
              </div>
            </CabinHero>

            <div>
              <h3 style={{ marginBottom: "1rem", fontSize: "1.7rem" }}>
                1. Select Dates &amp; Guests
              </h3>
              <PickerWrapper>
                <DayPicker
                  mode="range"
                  selected={range}
                  onSelect={setRange}
                  min={Number(settings.minBookingLength ?? 1)}
                  max={Number(settings.maxBookingLeng ?? 30)}
                  numberOfMonths={2}
                  disabled={(date) =>
                    isBefore(startOfDay(date), todayMidnight) ||
                    occupiedNightDates.some((d) => isSameDay(d, date))
                  }
                />
              </PickerWrapper>
            </div>

            <FormGrid>
              <Field>
                <label htmlFor="guest-count">Number of guests</label>
                <select
                  id="guest-count"
                  value={Math.min(numGuests, maxGuests)}
                  onChange={(e) => setNumGuests(Number(e.target.value))}
                >
                  {Array.from({ length: maxGuests }, (_, idx) => idx + 1).map(
                    (n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? "guest" : "guests"}
                      </option>
                    ),
                  )}
                </select>
              </Field>

              <Field>
                <label htmlFor="payment-option">Payment plan</label>
                <select
                  id="payment-option"
                  value={paymentType}
                  onChange={(e) => setPaymentType(e.target.value)}
                >
                  <option value="DEPOSIT">
                    Pay {settings.depositRate ?? 30}% Deposit Now
                  </option>
                  <option value="FULL">Pay 100% Full Stay Now</option>
                </select>
              </Field>
            </FormGrid>

            <ToggleBox>
              <div>
                <div style={{ fontWeight: 600 }}>
                  <HiOutlineSparkles
                    style={{ verticalAlign: "middle", marginRight: "0.5rem" }}
                  />
                  Include Daily Artisan Breakfast
                </div>
                <div style={{ fontSize: "1.25rem", color: "var(--color-grey-500)" }}>
                  {formatCurrency(settings.breakfastPrice ?? 150000)} per guest / night
                </div>
              </div>
              <input
                type="checkbox"
                checked={hasBreakFast}
                onChange={(e) => setHasBreakFast(e.target.checked)}
              />
            </ToggleBox>
          </Panel>

          <Panel>
            <h3 style={{ fontSize: "1.7rem" }}>2. Guest Details</h3>
            <FormGrid>
              <Field>
                <label htmlFor="guest-fullName">Full name</label>
                <input
                  id="guest-fullName"
                  placeholder="Nguyễn Văn An"
                  {...register("fullName", { required: "Full name is required" })}
                />
                {errors.fullName && (
                  <FieldError>{errors.fullName.message}</FieldError>
                )}
              </Field>

              <Field>
                <label htmlFor="guest-email">Email for confirmation &amp; lookup</label>
                <input
                  id="guest-email"
                  type="email"
                  placeholder="guest@example.com"
                  {...register("email", { required: "Email is required" })}
                />
                {errors.email && <FieldError>{errors.email.message}</FieldError>}
              </Field>

              <Field>
                <label htmlFor="guest-nationalID">National ID / Passport</label>
                <input
                  id="guest-nationalID"
                  placeholder="079201001234"
                  {...register("nationalID", {
                    required: "National ID or Passport is required",
                  })}
                />
                {errors.nationalID && (
                  <FieldError>{errors.nationalID.message}</FieldError>
                )}
              </Field>

              <Field>
                <label htmlFor="guest-nationality">Country / Region</label>
                <select
                  id="guest-nationality"
                  {...register("nationality", {
                    required: "Country is required",
                  })}
                >
                  {countryOptions.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>

              <Field className="full">
                <label htmlFor="guest-notes">Special requests (optional)</label>
                <textarea
                  id="guest-notes"
                  rows={3}
                  placeholder="Late arrival, airport shuttle, dietary preferences..."
                  {...register("observations")}
                />
              </Field>
            </FormGrid>

            <Button type="submit" size="large" disabled={isSubmitting || !quote}>
              {isSubmitting
                ? "Securing Cabin Hold..."
                : quote
                  ? `Hold Cabin & Proceed to Payment (${formatCurrency(dueNow)})`
                  : "Select Check-in & Check-out Dates"}
            </Button>
          </Panel>
        </form>

        <SummaryCard>
          <h3 style={{ fontFamily: "var(--font-display)", fontSize: "2.5rem" }}>
            Stay Summary
          </h3>

          {!range?.from || !range?.to ? (
            <p style={{ color: "var(--color-grey-500)" }}>
              Select check-in and check-out dates on the calendar to calculate
              exact pricing with tax and deposit.
            </p>
          ) : isQuoting ? (
            <Spinner />
          ) : quoteError ? (
            <FieldError>{quoteError.message}</FieldError>
          ) : quote ? (
            <>
              <PriceRow>
                <span>
                  {formatCurrency(quote.nightlyRate)} &times; {quote.numNights}{" "}
                  {quote.numNights === 1 ? "night" : "nights"}
                </span>
                <Mono>{formatCurrency(quote.cabinPrice)}</Mono>
              </PriceRow>

              {quote.extrasPrice > 0 && (
                <PriceRow>
                  <span>
                    Breakfast ({quote.numGuests} guests &times; {quote.numNights} nights)
                  </span>
                  <Mono>{formatCurrency(quote.extrasPrice)}</Mono>
                </PriceRow>
              )}

              <PriceRow>
                <span>VAT &amp; Service Tax ({quote.taxRate}%)</span>
                <Mono>{formatCurrency(quote.taxAmount)}</Mono>
              </PriceRow>

              <PriceRow className="total">
                <span>Total Stay</span>
                <Mono>{formatCurrency(quote.totalPrice)}</Mono>
              </PriceRow>

              <PriceRow className="deposit">
                <span>
                  {paymentType === "FULL"
                    ? "Due Today (Full Settlement)"
                    : `Due Today (${quote.depositRate}% Deposit)`}
                </span>
                <Mono>{formatCurrency(dueNow)}</Mono>
              </PriceRow>
            </>
          ) : null}

          <Notice>
            <HiOutlineClock />
            <span>
              Submitting creates an <strong>unconfirmed</strong> hold locked via
              row-level concurrency protection. Unpaid holds auto-release after
              15 minutes.
            </span>
          </Notice>

          <Notice>
            <HiOutlineShieldCheck />
            <span>
              Payments are verified via signed HMAC-SHA256 webhooks with
              idempotent processing.
            </span>
          </Notice>
        </SummaryCard>
      </Grid>
    </Container>
  );
}
