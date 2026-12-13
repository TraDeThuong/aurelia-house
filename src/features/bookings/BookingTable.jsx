import BookingRow from "./BookingRow";
import Table from "../../ui/Table";
import Menus from "../../ui/Menus";
import Empty from "../../ui/Empty";
import { useBookings } from "./useBookings";
import Spinner from "../../ui/Spinner"
import Pagination from "../../ui/Pagination";

function BookingTable() {
  const {bookings, isLoading, count} = useBookings();

  // // Thêm lỗi để test Error Boundary
  // if (!isLoading && bookings?.length > 0) {
  //   throw new Error("Test Error Boundary - This is a deliberate error!");
  // }

  if (isLoading) return <Spinner/>

  if (!bookings?.length) return <Empty resourceName="bookings" />
  

  return (
    <Menus>
      <Table columns="0.6fr 1.8fr 2.2fr 1.2fr 1.1fr 1.2fr 3.2rem">
        <Table.Header>
          <div>Cabin</div>
          <div>Guest</div>
          <div>Dates</div>
          <div>Status</div>
          <div>Payment</div>
          <div>Amount</div>
          <div></div>
        </Table.Header>

        <Table.Body
          data={bookings}
          render={(booking) => (
            <BookingRow key={booking.id} booking={booking} />
          )}
        />
        <Table.Footer >
          <Pagination count = {count}/>
        </Table.Footer>
      </Table>
    </Menus>
  );
}

export default BookingTable;
