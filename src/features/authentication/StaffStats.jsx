import {
  HiOutlineBriefcase,
  HiOutlineCheckBadge,
  HiOutlineShieldCheck,
  HiOutlineUserGroup,
} from "react-icons/hi2";
import SummaryGrid from "../../ui/SummaryGrid";
import Stat from "../dashboard/Stat";
import { useStaff } from "./useStaff";
import { useUser } from "./useUser";

export default function StaffStats() {
  const { summary, isLoading } = useStaff();
  const { user } = useUser();

  if (isLoading) return null;

  const {
    total = 0,
    active = 0,
    inactive = 0,
    departmentsCount = 0,
  } = summary;

  return (
    <SummaryGrid>
      <Stat
        title="Total Staff"
        color="blue"
        icon={<HiOutlineUserGroup />}
        value={total}
        hint="Registered team accounts"
      />
      <Stat
        title="Active Accounts"
        color="green"
        icon={<HiOutlineCheckBadge />}
        value={active}
        hint={`${inactive} inactive`}
      />
      <Stat
        title="Departments"
        color="indigo"
        icon={<HiOutlineBriefcase />}
        value={departmentsCount}
        hint="Operational teams"
      />
      <Stat
        title="Your Role"
        color="yellow"
        icon={<HiOutlineShieldCheck />}
        value={user?.user_metadata?.jobTitle || "Manager"}
        hint={user?.user_metadata?.fullName || user?.email}
      />
    </SummaryGrid>
  );
}
