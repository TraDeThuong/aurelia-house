import Empty from "../../ui/Empty";
import Menus from "../../ui/Menus";
import Spinner from "../../ui/Spinner";
import Table from "../../ui/Table";
import StaffRow from "./StaffRow";
import { useStaff } from "./useStaff";

export default function StaffTable() {
  const { staff, isLoading } = useStaff();

  if (isLoading) return <Spinner />;
  if (!staff.length) return <Empty resourceName="staff members" />;

  return (
    <Menus>
      <Table columns="2.2fr 1.6fr 1fr 1fr 3.2rem">
        <Table.Header>
          <div>Staff Member</div>
          <div>Role &amp; Department</div>
          <div>Status</div>
          <div>Joined</div>
          <div></div>
        </Table.Header>

        <Table.Body
          data={staff}
          render={(member) => <StaffRow key={member.id} member={member} />}
        />
      </Table>
    </Menus>
  );
}
