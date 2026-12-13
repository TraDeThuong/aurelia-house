import { useQuery } from "@tanstack/react-query";
import { getGuestsSummary } from "../../services/apiGuests";

export function useGuestsSummary() {
  const { isLoading, data: summary } = useQuery({
    queryKey: ["guests", "summary"],
    queryFn: getGuestsSummary,
  });

  return { isLoading, summary };
}
