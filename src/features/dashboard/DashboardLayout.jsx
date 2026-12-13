import styled from "styled-components";
import Spinner from "../../ui/Spinner";
import { useUser } from "../authentication/useUser";
import { useRecentBookings } from "./useRecentBookings";
import { useRecentStays } from "./useRecentStays";
import Stats from "../../features/dashboard/Stats";
import { useCabins } from "../../features/cabins/useCabins";
import SalesChart from "./SalesChart";
import DurationChart from "./DurationChart";
import TodayActivity from "../check-in-out/TodayActivity";
import { useDashboardOverview } from "./useDashboardOverview";
import CabinStatusCard from "./CabinStatusCard";
import PendingAndNotesCard from "./PendingAndNotesCard";

const StyledDashboardLayout = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr 1fr 1fr;
  grid-template-rows: auto 34rem auto auto;
  gap: 2.4rem;
`;

export default function DashboardLayout() {
  const { hasPermission } = useUser();
  const canViewRevenue = hasPermission("dashboard:revenue");

  const { isLoading: isBookingsLoading, bookings } = useRecentBookings({
    enabled: canViewRevenue,
  });
  const { isLoading: isStaysLoading, confirmedStays, numDays } = useRecentStays({
    enabled: canViewRevenue,
  });
  const { cabins = [], isLoading: isCabinsLoading } = useCabins();
  const { overview, isLoading: isOverviewLoading } = useDashboardOverview();

  if (isBookingsLoading || isStaysLoading || isCabinsLoading || isOverviewLoading) {
    return <Spinner />;
  }

  return (
    <StyledDashboardLayout>
      {canViewRevenue && (
        <Stats
          bookings={bookings}
          confirmedStays={confirmedStays}
          numDays={numDays}
          cabinCount={cabins.length}
        />
      )}

      <TodayActivity />

      {canViewRevenue && <DurationChart confirmedStays={confirmedStays} />}

      <CabinStatusCard overview={overview} />

      <PendingAndNotesCard overview={overview} />

      {canViewRevenue && <SalesChart bookings={bookings} numdDays={numDays} />}
    </StyledDashboardLayout>
  );
}
