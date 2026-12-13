import { useSearchParams } from "react-router-dom";
import Filter from "../../ui/Filter";
import SearchInput from "../../ui/SearchInput";
import SortBy from "../../ui/SortBy";
import TableOperations from "../../ui/TableOperations";

export default function GuestTableOperations() {
  const [searchParams, setSearchParams] = useSearchParams();
  const searchValue = searchParams.get("search") || "";

  function handleSearchChange(val) {
    if (val) searchParams.set("search", val);
    else searchParams.delete("search");
    searchParams.set("page", "1");
    setSearchParams(searchParams);
  }

  return (
    <TableOperations style={{ flexWrap: "wrap", justifyContent: "flex-end" }}>
      <SearchInput
        value={searchValue}
        onChange={handleSearchChange}
        placeholder="Search name, email, CCCD..."
      />

      <Filter
        filterField="stayFilter"
        options={[
          { value: "all", label: "All guests" },
          { value: "in-house", label: "In-house" },
          { value: "upcoming", label: "Upcoming" },
        ]}
      />

      <SortBy
        options={[
          { value: "startDate-desc", label: "Sort by joined (recent first)" },
          { value: "startDate-asc", label: "Sort by joined (earlier first)" },
          { value: "fullName-asc", label: "Sort by name (A-Z)" },
          { value: "fullName-desc", label: "Sort by name (Z-A)" },
        ]}
      />
    </TableOperations>
  );
}
