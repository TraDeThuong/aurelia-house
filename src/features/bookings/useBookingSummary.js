import { useQuery } from "@tanstack/react-query";
import { getBookingSummary } from "../../services/apiBookings";

export function useBookingSummary() {
  const { isLoading, data: summary } = useQuery({
    queryKey: ["bookings", "summary"],
    queryFn: getBookingSummary,
  });

  return { isLoading, summary };
}
