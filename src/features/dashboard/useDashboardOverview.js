import { useQuery } from "@tanstack/react-query";
import { getDashboardOverview } from "../../services/apiBookings";

export function useDashboardOverview() {
  const { isLoading, data, error } = useQuery({
    queryKey: ["dashboard-overview"],
    queryFn: getDashboardOverview,
  });

  return { isLoading, overview: data, error };
}
