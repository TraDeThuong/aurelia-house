import SignupForm from "../features/authentication/SignupForm";
import StaffStats from "../features/authentication/StaffStats";
import StaffTable from "../features/authentication/StaffTable";
import { useUser } from "../features/authentication/useUser";
import Button from "../ui/Button";
import Heading from "../ui/Heading";
import Modal from "../ui/Modal";
import Row from "../ui/Row";

function NewUsers() {
  const { hasPermission } = useUser();
  const canManageStaff = hasPermission("staff:manage");

  return (
    <>
      <Row type="horizontal">
        <Heading as="h1">Staff &amp; Access</Heading>
        {canManageStaff && (
          <Modal>
            <Modal.Open opens="add-staff">
              <Button>Add new staff</Button>
            </Modal.Open>
            <Modal.Window name="add-staff">
              <SignupForm />
            </Modal.Window>
          </Modal>
        )}
      </Row>

      <StaffStats />
      <StaffTable />
    </>
  );
}

export default NewUsers;
