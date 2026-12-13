import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import toast from "react-hot-toast";
import { getAuthToken } from "../services/apiClient";

const SOCKET_URL = import.meta.env.VITE_API_URL || window.location.origin;

export function useRealtimeBookings() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return undefined;

    const socket = io(SOCKET_URL, {
      auth: (cb) => cb({ token: getAuthToken() }),
      transports: ["websocket", "polling"],
      reconnectionAttempts: 5,
    });

    const invalidateAllBookingViews = () => {
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["booking"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
      queryClient.invalidateQueries({ queryKey: ["today-activity"] });
      queryClient.invalidateQueries({ queryKey: ["stays"] });
      queryClient.invalidateQueries({ queryKey: ["cabins"] });
      queryClient.invalidateQueries({ queryKey: ["guests"] });
    };

    const handleBookingCreated = () => {
      invalidateAllBookingViews();
    };

    const handleBookingUpdated = () => {
      invalidateAllBookingViews();
    };

    const handleBookingExpired = (payload) => {
      invalidateAllBookingViews();
      toast(`Booking #${payload?.bookingId ?? ""} expired (unpaid hold released)`, {
        icon: "⏱️",
      });
    };

    const handleBookingDeleted = () => {
      invalidateAllBookingViews();
    };

    socket.on("booking:created", handleBookingCreated);
    socket.on("booking:updated", handleBookingUpdated);
    socket.on("booking:expired", handleBookingExpired);
    socket.on("booking:deleted", handleBookingDeleted);

    return () => {
      socket.off("booking:created", handleBookingCreated);
      socket.off("booking:updated", handleBookingUpdated);
      socket.off("booking:expired", handleBookingExpired);
      socket.off("booking:deleted", handleBookingDeleted);
      socket.disconnect();
    };
  }, [queryClient]);
}
