import {
  HiOutlineBanknotes,
  HiOutlineCalendarDays,
  HiOutlineCheckCircle,
  HiOutlineClock,
} from "react-icons/hi2";
import SummaryGrid from "../../ui/SummaryGrid";
import Stat from "../dashboard/Stat";
import { formatCurrency } from "../../utils/helpers";
import { useBookingSummary } from "./useBookingSummary";

export default function BookingStats() {
  const { summary, isLoading } = useBookingSummary();

  if (isLoading || !summary) return null;

  const {
    totalCount = 0,
    unconfirmedCount = 0,
    checkedInCount = 0,
    checkedOutCount = 0,
    unpaidCount = 0,
    unpaidAmount = 0,
    totalRevenue = 0,
  } = summary;

  return (
    <SummaryGrid>
      <Stat
        title="Total Bookings"
        color="blue"
        icon={<HiOutlineCalendarDays />}
        value={totalCount}
        hint={`Total value: ${formatCurrency(totalRevenue)}`}
      />
      <Stat
        title="Unconfirmed"
        color="indigo"
        icon={<HiOutlineClock />}
        value={unconfirmedCount}
        hint="Awaiting check-in"
      />
      <Stat
        title="Checked In"
        color="green"
        icon={<HiOutlineCheckCircle />}
        value={checkedInCount}
        hint={`${checkedOutCount} checked out`}
      />
      <Stat
        title="Unpaid Balance"
        color="yellow"
        icon={<HiOutlineBanknotes />}
        value={formatCurrency(unpaidAmount)}
        hint={`${unpaidCount} unpaid bookings`}
      />
    </SummaryGrid>
  );
}
