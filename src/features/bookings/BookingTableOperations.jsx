import { useSearchParams } from "react-router-dom";
import SortBy from "../../ui/SortBy";
import Filter from "../../ui/Filter";
import Select from "../../ui/Select";
import SearchInput from "../../ui/SearchInput";
import TableOperations from "../../ui/TableOperations";

function BookingTableOperations() {
  const [searchParams, setSearchParams] = useSearchParams();
  const searchValue = searchParams.get("search") || "";
  const paidValue = searchParams.get("paid") || "all";

  function handleSearchChange(val) {
    if (val) searchParams.set("search", val);
    else searchParams.delete("search");
    searchParams.set("page", "1");
    setSearchParams(searchParams);
  }

  function handlePaidChange(e) {
    const val = e.target.value;
    if (val === "all") searchParams.delete("paid");
    else searchParams.set("paid", val);
    searchParams.set("page", "1");
    setSearchParams(searchParams);
  }

  return (
    <TableOperations style={{ flexWrap: "wrap", justifyContent: "flex-end" }}>
      <SearchInput
        value={searchValue}
        onChange={handleSearchChange}
        placeholder="Search guest, email, cabin..."
      />

      <Filter
        filterField="status"
        options={[
          { value: "all", label: "All" },
          { value: "checked-out", label: "Checked out" },
          { value: "checked-in", label: "Checked in" },
          { value: "unconfirmed", label: "Unconfirmed" },
          { value: "cancelled", label: "Cancelled" },
        ]}
      />

      <Select
        value={paidValue}
        onChange={handlePaidChange}
        type="white"
        options={[
          { value: "all", label: "All payments" },
          { value: "paid", label: "Paid only" },
          { value: "unpaid", label: "Unpaid only" },
        ]}
      />

      <SortBy
        options={[
          { value: "startDate-desc", label: "Sort by date (recent first)" },
          { value: "startDate-asc", label: "Sort by date (earlier first)" },
          {
            value: "totalPrice-desc",
            label: "Sort by amount (high first)",
          },
          { value: "totalPrice-asc", label: "Sort by amount (low first)" },
        ]}
      />
    </TableOperations>
  );
}

export default BookingTableOperations;
