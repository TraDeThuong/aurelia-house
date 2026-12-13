import { useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { updateBooking } from "../../services/apiBookings";

export function useCancelBooking() {
  const queryClient = useQueryClient();

  const { mutate: cancelBooking, isPending: isCancelling } = useMutation({
    mutationFn: (bookingId) => updateBooking(bookingId, { status: "cancelled" }),
    onSuccess: (data) => {
      toast.success(`Booking #${data.id} cancelled and dates released`);
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["booking", String(data.id)] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
      queryClient.invalidateQueries({ queryKey: ["today-activity"] });
    },
    onError: (err) => toast.error(err.message),
  });

  return { cancelBooking, isCancelling };
}
