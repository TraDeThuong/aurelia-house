import DashboardFilter from "../features/dashboard/DashboardFilter";
import DashboardLayout from "../features/dashboard/DashboardLayout";
import { useUser } from "../features/authentication/useUser";
import Heading from "../ui/Heading";
import Row from "../ui/Row";

function Dashboard() {
  const { hasPermission } = useUser();
  const canViewRevenue = hasPermission("dashboard:revenue");

  return (
    <>
      <Row type="horizontal">
        <Heading as="h1">Dashboard</Heading>
        {canViewRevenue && <DashboardFilter />}
      </Row>

      <DashboardLayout />
    </>
  );
}

export default Dashboard;
