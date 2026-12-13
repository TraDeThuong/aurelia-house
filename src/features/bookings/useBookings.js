import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getBookings } from "../../services/apiBookings";
import { useSearchParams } from "react-router-dom";
import { PAGE_SIZE } from "../../utils/constants";

export function useBookings () {
    const queryClient = useQueryClient ()
    const [searchParams] = useSearchParams()
    
    //FILTER
    const filterValue = searchParams.get ("status")
    const filter = !filterValue || filterValue === "all" 
        ? null
        : {field: "status", value: filterValue}

    const search = searchParams.get("search")?.trim() || ""
    const paid = searchParams.get("paid") || "all"

    //SORT
    const sortByRaw = searchParams.get("sortBy") || "startDate-desc"
    const [field, direction] = sortByRaw.split("-")
    const sortBy = {field, direction}

    // PAGINATION
    const page = !searchParams.get("page") 
    ? 1 
    : Number (searchParams.get("page"))


    // USE QUERY
    const {isLoading, data, error} = useQuery ({
            queryKey : ['bookings', filter, sortBy, page, search, paid],
            queryFn : ()=> getBookings ({filter, sortBy, page, search, paid}),
            staleTime: 0
  })

    const bookings = data?.data ?? [];
    const count = data?.count ?? 0;

  // PRE-FETCHING
  const pageCount = Math.ceil (count /PAGE_SIZE)

  if (page <pageCount)
    queryClient.prefetchQuery ({
        queryKey : ['bookings', filter, sortBy, page + 1, search, paid],
        queryFn : ()=> getBookings ({filter, sortBy, page: page + 1, search, paid}),
    })


  if (page > 1)
    queryClient.prefetchQuery ({
        queryKey : ['bookings', filter, sortBy, page - 1, search, paid],
        queryFn : ()=> getBookings ({filter, sortBy, page: page - 1, search, paid }),
    })




  return {isLoading, error, bookings, count}
}