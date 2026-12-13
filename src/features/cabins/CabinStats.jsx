import {
  HiOutlineBanknotes,
  HiOutlineCheckCircle,
  HiOutlineHomeModern,
  HiOutlineUserGroup,
} from "react-icons/hi2";
import SummaryGrid from "../../ui/SummaryGrid";
import Stat from "../dashboard/Stat";
import { formatCurrency } from "../../utils/helpers";
import { useCabins } from "./useCabins";

export default function CabinStats() {
  const { cabins = [], isLoading } = useCabins();

  if (isLoading || !cabins.length) return null;

  const totalCabins = cabins.length;
  const totalCapacity = cabins.reduce((sum, c) => sum + (c.maxCapacity ?? 0), 0);
  const occupiedNow = cabins.filter((c) => c.isOccupiedNow).length;
  const discountedCount = cabins.filter((c) => (c.discount ?? 0) > 0).length;
  const avgRate =
    cabins.reduce(
      (sum, c) => sum + ((c.regularPrice ?? 0) - (c.discount ?? 0)),
      0,
    ) / totalCabins;

  return (
    <SummaryGrid>
      <Stat
        title="Total Cabins"
        color="blue"
        icon={<HiOutlineHomeModern />}
        value={totalCabins}
        hint={`${discountedCount} with active discount`}
      />
      <Stat
        title="Total Capacity"
        color="indigo"
        icon={<HiOutlineUserGroup />}
        value={`${totalCapacity} guests`}
        hint={`Avg ${Math.round(totalCapacity / totalCabins)} guests / cabin`}
      />
      <Stat
        title="Occupied Now"
        color="green"
        icon={<HiOutlineCheckCircle />}
        value={`${occupiedNow} / ${totalCabins}`}
        hint={`${totalCabins - occupiedNow} cabins available`}
      />
      <Stat
        title="Avg Nightly Rate"
        color="yellow"
        icon={<HiOutlineBanknotes />}
        value={formatCurrency(Math.round(avgRate))}
        hint="After active discounts"
      />
    </SummaryGrid>
  );
}
