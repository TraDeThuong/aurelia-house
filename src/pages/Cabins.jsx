import Heading from "../ui/Heading";
import Row from "../ui/Row";
import CabinTable from "../features/cabins/CabinTable";
import AddCabin from "../features/cabins/AddCabin";
import CabinTableOperations from "../features/cabins/CabinTableOperations";
import CabinStats from "../features/cabins/CabinStats";
import { useUser } from "../features/authentication/useUser";

function Cabins() {
  const { hasPermission } = useUser();

  return (
    <>
      <Row type="horizontal">
        <Heading as="h1">All cabins</Heading>
        <CabinTableOperations />
      </Row>
      <CabinStats />
      <Row>
        <CabinTable />
        {hasPermission("cabins:create") && <AddCabin />}
      </Row>
    </>
  );
}

export default Cabins;
