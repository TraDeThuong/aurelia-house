import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import toast from "react-hot-toast";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import styled from "styled-components";
import {
  HiArrowLeft,
  HiOutlineCheckCircle,
  HiOutlineClock,
  HiOutlineQrCode,
  HiOutlineShieldCheck,
} from "react-icons/hi2";
import {
  createPublicPaymentIntent,
  lookupPublicBooking,
  triggerSandboxPay,
} from "../services/apiPublic";
import { formatCurrency } from "../utils/helpers";
import Button from "../ui/Button";
import Spinner from "../ui/Spinner";
import Tag from "../ui/Tag";

const Container = styled.div`
  max-width: 112rem;
  margin: 0 auto;
  padding: 3.2rem 2.8rem 4.8rem;
  display: flex;
  flex-direction: column;
  gap: 2.4rem;
`;

const Card = styled.section`
  background-color: var(--color-grey-0);
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-md);
  box-shadow: var(--shadow-sm);
  padding: 2.4rem 2.8rem;
  display: flex;
  flex-direction: column;
  gap: 1.8rem;
`;

const LookupForm = styled.form`
  display: grid;
  grid-template-columns: 1fr 1.2fr auto;
  gap: 1.4rem;
  align-items: end;

  @media (max-width: 720px) {
    grid-template-columns: 1fr;
  }
`;

const Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.6rem;

  & label {
    font-size: 1.25rem;
    font-weight: 600;
    color: var(--color-grey-600);
  }

  & input {
    padding: 0.95rem 1.2rem;
    border: 1px solid var(--color-grey-300);
    border-radius: var(--border-radius-sm);
    background-color: var(--color-grey-0);
    color: var(--color-grey-800);
    font-size: 1.4rem;
  }
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: 1.35fr 1fr;
  gap: 2.4rem;
  align-items: start;

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
  }
`;

const HeaderRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 1.2rem;
`;

const CodeTitle = styled.h1`
  font-family: var(--font-mono);
  font-size: 2.6rem;
  font-weight: 700;
  color: var(--color-grey-900);
`;

const TagsRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.8rem;
`;

const CountdownBanner = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 1rem;
  padding: 1.4rem 1.8rem;
  border-radius: var(--border-radius-sm);
  background-color: var(--color-yellow-100);
  color: var(--color-yellow-700);
  font-weight: 600;
`;

const CountdownClock = styled.span`
  font-family: var(--font-mono);
  font-size: 2rem;
  font-weight: 700;
`;

const PriceRow = styled.div`
  display: flex;
  justify-content: space-between;
  font-size: 1.45rem;
  color: var(--color-grey-600);

  &.total {
    padding-top: 1.2rem;
    border-top: 1px solid var(--color-grey-200);
    font-size: 1.75rem;
    font-weight: 700;
    color: var(--color-grey-900);
  }
`;

const QrCard = styled(Card)`
  align-items: center;
  text-align: center;
`;

const QrFrame = styled.div`
  padding: 1.2rem;
  border-radius: var(--border-radius-md);
  border: 1px solid var(--color-grey-200);
  background-color: #faf7f2;

  & img {
    width: 21rem;
    height: 21rem;
    display: block;
  }
`;

const PlanToggle = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.8rem;
  width: 100%;
`;

const PlanButton = styled.button`
  padding: 0.9rem 1.2rem;
  border-radius: var(--border-radius-sm);
  border: 1px solid
    ${(props) =>
      props.$active ? "var(--color-brand-600)" : "var(--color-grey-300)"};
  background-color: ${(props) =>
    props.$active ? "var(--color-brand-100)" : "var(--color-grey-0)"};
  color: var(--color-grey-800);
  font-size: 1.3rem;
  font-weight: 600;
`;

function formatCountdown(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = String(Math.floor(totalSec / 60)).padStart(2, "0");
  const secs = String(totalSec % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

const STATUS_TAG = {
  unconfirmed: "blue",
  "checked-in": "green",
  "checked-out": "silver",
  cancelled: "red",
};

export default function GuestBookingLookup() {
  const { bookingCode: routeCode } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const urlToken = searchParams.get("token") || "";
  const urlEmail = searchParams.get("email") || "";

  const [codeInput, setCodeInput] = useState(routeCode || "");
  const [emailInput, setEmailInput] = useState(urlEmail);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const activeCode = routeCode || "";
  const activeEmail = urlEmail;
  const activeToken = urlToken;

  const canQuery = Boolean(activeCode && (activeEmail || activeToken));

  const queryKey = ["public-booking-lookup", activeCode, activeEmail, activeToken];

  const {
    data,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey,
    queryFn: () =>
      lookupPublicBooking({
        bookingCode: activeCode,
        email: activeEmail || undefined,
        token: activeToken || undefined,
      }),
    enabled: canQuery,
    retry: false,
    refetchInterval: (query) => {
      const b = query.state.data?.booking;
      if (b?.status === "unconfirmed" && !b?.isPaid) return 5000;
      return false;
    },
  });

  const booking = data?.booking;
  const payment = data?.payment;
  const settings = data?.settings || {};

  useEffect(() => {
    if (!booking?.holdExpiresAt || booking.isPaid || booking.status !== "unconfirmed") {
      return undefined;
    }

    const timer = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (new Date(booking.holdExpiresAt).getTime() <= current) {
        refetch();
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [booking?.holdExpiresAt, booking?.isPaid, booking?.status, refetch]);

  const { mutate: switchPaymentPlan, isPending: isSwitchingPlan } = useMutation({
    mutationFn: (paymentType) =>
      createPublicPaymentIntent(booking.bookingCode, {
        ...(activeEmail ? { email: activeEmail } : {}),
        ...(activeToken ? { token: activeToken } : {}),
        paymentType,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      toast.success("Payment QR updated");
    },
    onError: (err) => toast.error(err.message),
  });

  const { mutate: simulatePayment, isPending: isPaying } = useMutation({
    mutationFn: () =>
      triggerSandboxPay(booking.bookingCode, {
        ...(activeEmail ? { email: activeEmail } : {}),
        ...(activeToken ? { token: activeToken } : {}),
        orderCode: payment?.orderCode,
      }),
    onSuccess: () => {
      toast.success("Payment verified via signed HMAC webhook!");
      queryClient.invalidateQueries({ queryKey });
      refetch();
    },
    onError: (err) => toast.error(err.message),
  });

  function handleLookupSubmit(e) {
    e.preventDefault();
    const cleanedCode = codeInput.trim().toUpperCase();
    const cleanedEmail = emailInput.trim();
    if (!cleanedCode || !cleanedEmail) {
      toast.error("Please enter both Reservation Code and Email");
      return;
    }
    navigate(
      `/stay/lookup/${encodeURIComponent(cleanedCode)}?email=${encodeURIComponent(cleanedEmail)}`,
    );
  }

  const holdRemainingMs =
    booking?.holdExpiresAt && booking.status === "unconfirmed" && !booking.isPaid
      ? Math.max(0, new Date(booking.holdExpiresAt).getTime() - nowMs)
      : 0;

  return (
    <Container>
      <Link
        to="/stay"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "0.8rem",
          fontWeight: 600,
          color: "var(--color-brand-700)",
        }}
      >
        <HiArrowLeft /> Back to residences
      </Link>

      <Card>
        <h2 style={{ fontFamily: "var(--font-display)", fontSize: "2.8rem" }}>
          Find Your Reservation
        </h2>
        <LookupForm onSubmit={handleLookupSubmit}>
          <Field>
            <label htmlFor="lookup-code">Reservation Code</label>
            <input
              id="lookup-code"
              placeholder="TWO-261213-A1B2"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
            />
          </Field>

          <Field>
            <label htmlFor="lookup-email">Guest Email</label>
            <input
              id="lookup-email"
              type="email"
              placeholder="guest@example.com"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
            />
          </Field>

          <Button type="submit">Look Up Stay</Button>
        </LookupForm>
      </Card>

      {canQuery && isLoading && <Spinner />}

      {canQuery && error && (
        <Card>
          <p style={{ color: "var(--color-red-700)", fontWeight: 600 }}>
            {error.message}
          </p>
        </Card>
      )}

      {booking && (
        <Grid>
          <Card>
            <HeaderRow>
              <div>
                <div
                  style={{
                    fontSize: "1.2rem",
                    textTransform: "uppercase",
                    letterSpacing: "0.1em",
                    color: "var(--color-grey-500)",
                  }}
                >
                  Reservation Reference
                </div>
                <CodeTitle>{booking.bookingCode}</CodeTitle>
              </div>

              <TagsRow>
                <Tag type={STATUS_TAG[booking.status] || "silver"}>
                  {booking.status.replace("-", " ")}
                </Tag>
                <Tag type={booking.isPaid ? "green" : "yellow"}>
                  {booking.isPaid ? "Paid" : "Awaiting Payment"}
                </Tag>
              </TagsRow>
            </HeaderRow>

            {booking.status === "unconfirmed" && !booking.isPaid && booking.holdExpiresAt && (
              <CountdownBanner>
                <span style={{ display: "inline-flex", alignItems: "center", gap: "0.8rem" }}>
                  <HiOutlineClock style={{ width: "2rem", height: "2rem" }} />
                  Cabin hold expires automatically if unpaid
                </span>
                <CountdownClock>{formatCountdown(holdRemainingMs)}</CountdownClock>
              </CountdownBanner>
            )}

            {booking.status === "cancelled" && (
              <div
                style={{
                  padding: "1.2rem 1.6rem",
                  borderRadius: "var(--border-radius-sm)",
                  backgroundColor: "var(--color-red-100)",
                  color: "var(--color-red-700)",
                  fontWeight: 600,
                }}
              >
                This reservation was cancelled or its hold window expired.
              </div>
            )}

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "1.4rem",
                padding: "1.4rem 0",
                borderTop: "1px solid var(--color-grey-200)",
                borderBottom: "1px solid var(--color-grey-200)",
              }}
            >
              <div>
                <div style={{ fontSize: "1.2rem", color: "var(--color-grey-500)" }}>
                  Residence
                </div>
                <div style={{ fontWeight: 700, fontSize: "1.6rem" }}>
                  Cabin {booking.cabin?.name}
                </div>
              </div>
              <div>
                <div style={{ fontSize: "1.2rem", color: "var(--color-grey-500)" }}>
                  Guest
                </div>
                <div style={{ fontWeight: 700 }}>{booking.guest?.fullName}</div>
                <div style={{ fontSize: "1.25rem", color: "var(--color-grey-500)" }}>
                  {booking.guest?.email}
                </div>
              </div>
              <div>
                <div style={{ fontSize: "1.2rem", color: "var(--color-grey-500)" }}>
                  Check-in
                </div>
                <div style={{ fontWeight: 600 }}>
                  {format(new Date(booking.startDate), "EEE, dd MMM yyyy")} ({settings.checkInTime || "14:00"})
                </div>
              </div>
              <div>
                <div style={{ fontSize: "1.2rem", color: "var(--color-grey-500)" }}>
                  Check-out
                </div>
                <div style={{ fontWeight: 600 }}>
                  {format(new Date(booking.endDate), "EEE, dd MMM yyyy")} ({settings.checkOutTime || "11:00"})
                </div>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
              <PriceRow>
                <span>Cabin ({booking.numNights} nights)</span>
                <span style={{ fontFamily: "var(--font-mono)" }}>
                  {formatCurrency(booking.cabinPrice)}
                </span>
              </PriceRow>
              {booking.extrasPrice > 0 && (
                <PriceRow>
                  <span>Artisan Breakfast</span>
                  <span style={{ fontFamily: "var(--font-mono)" }}>
                    {formatCurrency(booking.extrasPrice)}
                  </span>
                </PriceRow>
              )}
              {booking.taxAmount > 0 && (
                <PriceRow>
                  <span>VAT &amp; Service Tax</span>
                  <span style={{ fontFamily: "var(--font-mono)" }}>
                    {formatCurrency(booking.taxAmount)}
                  </span>
                </PriceRow>
              )}
              <PriceRow className="total">
                <span>Total Reservation</span>
                <span style={{ fontFamily: "var(--font-mono)" }}>
                  {formatCurrency(booking.totalPrice)}
                </span>
              </PriceRow>
              <PriceRow>
                <span>Amount Settled</span>
                <span style={{ fontFamily: "var(--font-mono)", color: "var(--color-green-700)", fontWeight: 700 }}>
                  {formatCurrency(booking.paidAmount)}
                </span>
              </PriceRow>
              {booking.remainingAmount > 0 && (
                <PriceRow>
                  <span>Balance Due at Check-in</span>
                  <span style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>
                    {formatCurrency(booking.remainingAmount)}
                  </span>
                </PriceRow>
              )}
            </div>
          </Card>

          <div style={{ display: "flex", flexDirection: "column", gap: "2.4rem" }}>
            {!booking.isPaid && booking.status === "unconfirmed" && payment && (
              <QrCard>
                <h3 style={{ fontFamily: "var(--font-display)", fontSize: "2.4rem" }}>
                  VietQR Sandbox Payment
                </h3>
                <p style={{ fontSize: "1.35rem", color: "var(--color-grey-500)" }}>
                  Order <strong style={{ fontFamily: "var(--font-mono)" }}>{payment.orderCode}</strong>
                </p>

                <PlanToggle>
                  <PlanButton
                    type="button"
                    $active={payment.paymentType === "DEPOSIT"}
                    disabled={isSwitchingPlan}
                    onClick={() => switchPaymentPlan("DEPOSIT")}
                  >
                    Deposit ({settings.depositRate ?? 30}%)
                  </PlanButton>
                  <PlanButton
                    type="button"
                    $active={payment.paymentType === "FULL"}
                    disabled={isSwitchingPlan}
                    onClick={() => switchPaymentPlan("FULL")}
                  >
                    Full Stay (100%)
                  </PlanButton>
                </PlanToggle>

                <QrFrame>
                  <img src={payment.qrCodeDataUrl} alt="VietQR Payment Code" />
                </QrFrame>

                <div style={{ fontFamily: "var(--font-mono)", fontSize: "2.1rem", fontWeight: 700 }}>
                  {formatCurrency(payment.amount)}
                </div>

                {data?.sandboxEnabled && (
                  <Button
                    type="button"
                    size="large"
                    disabled={isPaying}
                    onClick={() => simulatePayment()}
                    style={{ width: "100%" }}
                  >
                    {isPaying
                      ? "Verifying HMAC Webhook..."
                      : "Simulate VietQR Payment (Signed Webhook)"}
                  </Button>
                )}

                <span
                  style={{
                    fontSize: "1.2rem",
                    color: "var(--color-grey-500)",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.5rem",
                  }}
                >
                  <HiOutlineShieldCheck />
                  HMAC-SHA256 verified &amp; idempotent webhook
                </span>
              </QrCard>
            )}

            {booking.isPaid && (
              <QrCard>
                <HiOutlineCheckCircle
                  style={{
                    width: "4.4rem",
                    height: "4.4rem",
                    color: "var(--color-green-700)",
                  }}
                />
                <h3 style={{ fontFamily: "var(--font-display)", fontSize: "2.4rem" }}>
                  Payment Confirmed
                </h3>
                <p style={{ fontSize: "1.35rem", color: "var(--color-grey-600)" }}>
                  Your residence hold is secured and the auto-expiry timer has
                  been cancelled. Present this QR pass at reception on arrival.
                </p>

                {data?.passQrDataUrl && (
                  <QrFrame>
                    <img src={data.passQrDataUrl} alt="Reservation Check-in QR Pass" />
                  </QrFrame>
                )}

                <span
                  style={{
                    fontFamily: "var(--font-mono)",
                    fontSize: "1.3rem",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.5rem",
                  }}
                >
                  <HiOutlineQrCode /> {booking.bookingCode}
                </span>
              </QrCard>
            )}
          </div>
        </Grid>
      )}
    </Container>
  );
}
