import { useSearchParams } from "react-router-dom";
import TableOperations from "../../ui/TableOperations";
import Filter from "../../ui/Filter";
import SortBy from "../../ui/SortBy";
import SearchInput from "../../ui/SearchInput";
import Select from "../../ui/Select";

export default function CabinTableOperations() {
  const [searchParams, setSearchParams] = useSearchParams();
  const searchValue = searchParams.get("search") || "";
  const viewValue = searchParams.get("view") || "table";

  function handleSearchChange(val) {
    if (val) searchParams.set("search", val);
    else searchParams.delete("search");
    setSearchParams(searchParams);
  }

  function handleViewChange(e) {
    searchParams.set("view", e.target.value);
    setSearchParams(searchParams);
  }

  return (
    <TableOperations style={{ flexWrap: "wrap", justifyContent: "flex-end" }}>
      <SearchInput
        value={searchValue}
        onChange={handleSearchChange}
        placeholder="Search cabin or description..."
      />

      <Filter
        filterField="discount"
        options={[
          { value: "all", label: "All" },
          { value: "no-discount", label: "No Discount" },
          { value: "with-discount", label: "With Discount" },
        ]}
      />

      <SortBy
        options={[
          { value: "name-asc", label: "Sort by name (A-Z)" },
          { value: "name-desc", label: "Sort by name (Z-A)" },
          { value: "regularPrice-asc", label: "Sort by price (low first)" },
          { value: "regularPrice-desc", label: "Sort by price (high first)" },
          { value: "maxCapacity-asc", label: "Sort by capacity (low first)" },
          { value: "maxCapacity-desc", label: "Sort by capacity (high first)" },
        ]}
      />

      <Select
        value={viewValue}
        onChange={handleViewChange}
        type="white"
        options={[
          { value: "table", label: "Table view" },
          { value: "cards", label: "Cards view" },
        ]}
      />
    </TableOperations>
  );
}
