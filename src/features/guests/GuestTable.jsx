import Empty from "../../ui/Empty";
import Menus from "../../ui/Menus";
import Pagination from "../../ui/Pagination";
import Spinner from "../../ui/Spinner";
import Table from "../../ui/Table";
import GuestRow from "./GuestRow";
import { useGuests } from "./useGuests";

export default function GuestTable() {
  const { guests, isLoading, count } = useGuests();

  if (isLoading) return <Spinner />;
  if (!guests?.length) return <Empty resourceName="guests" />;

  return (
    <Menus>
      <Table columns="1.8fr 1.1fr 1.3fr 1.3fr 1fr 0.8fr">
        <Table.Header>
          <div>Guest</div>
          <div>National ID</div>
          <div>Nationality</div>
          <div>Stays &amp; Spent</div>
          <div>Status</div>
          <div></div>
        </Table.Header>

        <Table.Body
          data={guests}
          render={(guest) => (
            <GuestRow key={guest.id} guest={guest} />
          )}
        />

        <Table.Footer>
          <Pagination count={count} />
        </Table.Footer>
      </Table>
    </Menus>
  );
}