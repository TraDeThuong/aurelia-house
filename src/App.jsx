import React, { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { Toaster } from "react-hot-toast";
import GlobalStyle from "./styles/GlobalStyle";
import AppLayout from "./ui/AppLayout";
import ProtectedRoute from "./ui/ProtectedRoute";
import RoleRoute from "./ui/RoleRoute";
import Spinner from "./ui/Spinner";
import { DarkModeProvider } from "./context/DarkModeContext";
import { ReservationProvider } from "./context/ReservationContext";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const Account = lazy(() => import("./pages/Account"));
const Bookings = lazy(() => import("./pages/Bookings"));
const Booking = lazy(() => import("./pages/Booking"));
const Checkin = lazy(() => import("./pages/Checkin"));
const Cabins = lazy(() => import("./pages/Cabins"));
const Settings = lazy(() => import("./pages/Settings"));
const Users = lazy(() => import("./pages/Users"));
const Guests = lazy(() => import("./pages/Guests"));
const Inbox = lazy(() => import("./pages/Inbox"));
const Copilot = lazy(() => import("./pages/Copilot"));
const Login = lazy(() => import("./pages/Login"));
const PageNotFound = lazy(() => import("./pages/PageNotFound"));
const GuestPortalLayout = lazy(() => import("./features/portal/GuestPortalLayout"));
const GuestPortal = lazy(() => import("./pages/GuestPortal"));
const GuestBookCabin = lazy(() => import("./pages/GuestBookCabin"));
const GuestBookingLookup = lazy(() => import("./pages/GuestBookingLookup"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
    },
  },
});

export default function App() {
  return (
    <DarkModeProvider>
      <ReservationProvider>
        <QueryClientProvider client={queryClient}>
          <ReactQueryDevtools
            initialIsOpen={false}
            buttonPosition="bottom-left"
          />
          <GlobalStyle />
          <BrowserRouter>
            <Suspense fallback={<Spinner />}>
              <Routes>
                <Route
                  element={
                    <ProtectedRoute>
                      <AppLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<Navigate replace to="dashboard" />} />
                  <Route path="dashboard" element={<Dashboard />} />
                  <Route path="account" element={<Account />} />
                  <Route
                    path="bookings"
                    element={
                      <RoleRoute allowedRoles={["ADMIN", "MANAGER", "RECEPTIONIST"]}>
                        <Bookings />
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="bookings/:bookingId"
                    element={
                      <RoleRoute allowedRoles={["ADMIN", "MANAGER", "RECEPTIONIST"]}>
                        <Booking />
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="checkin/:bookingId"
                    element={
                      <RoleRoute allowedRoles={["ADMIN", "MANAGER", "RECEPTIONIST"]}>
                        <Checkin />
                      </RoleRoute>
                    }
                  />
                  <Route path="cabins" element={<Cabins />} />
                  <Route
                    path="settings"
                    element={
                      <RoleRoute allowedRoles={["ADMIN", "MANAGER"]}>
                        <Settings />
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="users"
                    element={
                      <RoleRoute allowedRoles={["ADMIN", "MANAGER"]}>
                        <Users />
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="guests"
                    element={
                      <RoleRoute allowedRoles={["ADMIN", "MANAGER", "RECEPTIONIST"]}>
                        <Guests />
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="inbox"
                    element={
                      <RoleRoute allowedRoles={["ADMIN", "MANAGER", "RECEPTIONIST"]}>
                        <Inbox />
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="copilot"
                    element={
                      <RoleRoute allowedRoles={["ADMIN", "MANAGER", "RECEPTIONIST"]}>
                        <Copilot />
                      </RoleRoute>
                    }
                  />
                </Route>

                <Route path="stay" element={<GuestPortalLayout />}>
                  <Route index element={<GuestPortal />} />
                  <Route path="book/:cabinId" element={<GuestBookCabin />} />
                  <Route path="lookup" element={<GuestBookingLookup />} />
                  <Route path="lookup/:bookingCode" element={<GuestBookingLookup />} />
                </Route>

                <Route path="login" element={<Login />} />
                <Route path="*" element={<PageNotFound />} />
              </Routes>
            </Suspense>
          </BrowserRouter>

          <Toaster
            position="top-center"
            gutter={12}
            containerStyle={{ margin: "8px" }}
            toastOptions={{
              success: {
                duration: 3000,
              },
              error: {
                duration: 5000,
              },
              style: {
                fontSize: "15px",
                maxWidth: "500px",
                padding: "14px 22px",
                backgroundColor: "var(--color-grey-0)",
                color: "var(--color-grey-700)",
                border: "1px solid var(--color-grey-200)",
                boxShadow: "var(--shadow-lg)",
              },
            }}
          />
        </QueryClientProvider>
      </ReservationProvider>
    </DarkModeProvider>
  );
}
