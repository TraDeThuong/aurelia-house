import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import styled from "styled-components";
import { HiOutlineClipboardDocumentList } from "react-icons/hi2";
import { getBookingAuditLogs } from "../../services/apiBookings";
import Heading from "../../ui/Heading";
import Spinner from "../../ui/Spinner";
import Tag from "../../ui/Tag";

const AuditBox = styled.section`
  background-color: var(--color-grey-0);
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-md);
  box-shadow: var(--shadow-sm);
  padding: 2.4rem 3.2rem;
  display: flex;
  flex-direction: column;
  gap: 1.6rem;
`;

const AuditHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 0.8rem;

  & svg {
    width: 2.2rem;
    height: 2.2rem;
    color: var(--color-brand-600);
  }
`;

const Timeline = styled.ul`
  display: flex;
  flex-direction: column;
  gap: 1rem;
`;

const TimelineRow = styled.li`
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  padding: 1rem 1.4rem;
  border-radius: var(--border-radius-sm);
  border: 1px solid var(--color-grey-200);
  background-color: var(--color-grey-50);
  font-size: 1.3rem;
`;

const ActionBadgeColor = {
  BOOKING_CREATED: "blue",
  BOOKING_CREATED_WITH_GUEST: "blue",
  PUBLIC_BOOKING_CREATED: "indigo",
  PAYMENT_CONFIRMED_WEBHOOK: "green",
  BOOKING_CHECKED_IN: "green",
  BOOKING_CHECKED_OUT: "silver",
  BOOKING_CANCELLED: "red",
  BOOKING_AUTO_EXPIRED: "red",
};

export default function BookingAuditTrail({ bookingId }) {
  const { data: logs = [], isLoading } = useQuery({
    queryKey: ["booking-audit-logs", bookingId],
    queryFn: () => getBookingAuditLogs(bookingId),
    enabled: Boolean(bookingId),
  });

  return (
    <AuditBox>
      <AuditHeader>
        <HiOutlineClipboardDocumentList />
        <Heading as="h2">Audit Trail</Heading>
      </AuditHeader>

      {isLoading ? (
        <Spinner />
      ) : logs.length === 0 ? (
        <p style={{ color: "var(--color-grey-500)", fontSize: "1.35rem" }}>
          No audit events recorded for this booking.
        </p>
      ) : (
        <Timeline>
          {logs.map((log) => (
            <TimelineRow key={log.id}>
              <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
                <Tag type={ActionBadgeColor[log.action] || "silver"}>
                  {log.action}
                </Tag>
                {log.fromStatus && log.toStatus && log.fromStatus !== log.toStatus && (
                  <span>
                    {log.fromStatus} &rarr; <strong>{log.toStatus}</strong>
                  </span>
                )}
                <span style={{ color: "var(--color-grey-500)" }}>
                  by {log.actor ? `${log.actor.fullName} (${log.actor.jobTitle})` : "System / Webhook"}
                </span>
              </div>

              <span style={{ fontFamily: "var(--font-mono)", fontSize: "1.2rem", color: "var(--color-grey-500)" }}>
                {format(new Date(log.createdAt), "dd/MM/yyyy HH:mm:ss")}
              </span>
            </TimelineRow>
          ))}
        </Timeline>
      )}
    </AuditBox>
  );
}
