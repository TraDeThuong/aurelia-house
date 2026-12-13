import {
  HiOutlineGlobeAlt,
  HiOutlineHomeModern,
  HiOutlineSparkles,
  HiOutlineUserGroup,
} from "react-icons/hi2";
import SummaryGrid from "../../ui/SummaryGrid";
import Stat from "../dashboard/Stat";
import { useGuestsSummary } from "./useGuestsSummary";

export default function GuestStats() {
  const { summary, isLoading } = useGuestsSummary();

  if (isLoading || !summary) return null;

  const {
    totalGuests = 0,
    totalCountries = 0,
    inHouseGuests = 0,
    repeatGuests = 0,
  } = summary;

  return (
    <SummaryGrid>
      <Stat
        title="Total Guests"
        color="blue"
        icon={<HiOutlineUserGroup />}
        value={totalGuests}
        hint="Registered guest profiles"
      />
      <Stat
        title="Nationalities"
        color="indigo"
        icon={<HiOutlineGlobeAlt />}
        value={totalCountries}
        hint="Countries represented"
      />
      <Stat
        title="In-House Now"
        color="green"
        icon={<HiOutlineHomeModern />}
        value={inHouseGuests}
        hint="Currently checked-in"
      />
      <Stat
        title="Repeat Guests"
        color="yellow"
        icon={<HiOutlineSparkles />}
        value={repeatGuests}
        hint="2+ stays recorded"
      />
    </SummaryGrid>
  );
}
