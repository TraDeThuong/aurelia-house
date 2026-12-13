import styled from "styled-components";
import { NavLink } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  HiOutlineHome,
  HiOutlineCalendarDays,
  HiOutlineHomeModern,
  HiOutlineCog6Tooth,
  HiOutlineUserGroup,
  HiOutlineUser,
  HiOutlineChatBubbleLeftRight,
  HiOutlineSparkles,
} from "react-icons/hi2";
import { useUser } from "../features/authentication/useUser";
import { getStaffUnreadCount } from "../services/apiChat";

const NavList = styled.ul`
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
`;

const StyledNavLink = styled(NavLink)`
  &:link,
  &:visited {
    position: relative;
    display: flex;
    align-items: center;
    gap: 1.4rem;

    color: var(--color-grey-500);
    font-size: 1.5rem;
    font-weight: 500;
    padding: 1.2rem 1.8rem;
    border-radius: var(--border-radius-md);
    border: 1px solid transparent;
    transition: all 0.25s ease;
  }

  &:hover {
    color: var(--color-grey-700);
    background-color: var(--color-grey-50);
  }

  &.active:link,
  &.active:visited {
    color: var(--color-grey-800);
    background-color: var(--color-grey-100);
    border-color: var(--color-grey-200);
    font-weight: 600;
    box-shadow: var(--shadow-sm);
  }

  &.active:link::before,
  &.active:visited::before {
    content: "";
    position: absolute;
    left: 0;
    top: 22%;
    bottom: 22%;
    width: 3px;
    border-radius: 0 3px 3px 0;
    background-color: var(--color-brand-600);
  }

  & svg {
    width: 2.1rem;
    height: 2.1rem;
    color: var(--color-grey-400);
    transition: all 0.25s ease;
  }

  &:hover svg {
    color: var(--color-brand-600);
  }

  &.active:link svg,
  &.active:visited svg {
    color: var(--color-brand-600);
  }
`;

const UnreadBadge = styled.span`
  margin-left: auto;
  min-width: 2.1rem;
  height: 2.1rem;
  padding: 0 0.6rem;
  border-radius: 999px;
  background-color: var(--color-brand-600);
  color: #faf7f2;
  font-size: 1.15rem;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
`;

export default function MainNav() {
  const { hasPermission } = useUser();
  const canAccessInbox = hasPermission("nav:inbox");

  const { data: unreadData } = useQuery({
    queryKey: ["staff-chat-unread"],
    queryFn: getStaffUnreadCount,
    enabled: canAccessInbox,
    staleTime: 15000,
  });

  const unreadCount = unreadData?.unreadCount ?? 0;

  return (
    <nav>
      <NavList>
        {hasPermission("nav:dashboard") && (
          <li>
            <StyledNavLink to="/dashboard">
              <HiOutlineHome />
              <span>Dashboard</span>
            </StyledNavLink>
          </li>
        )}
        {hasPermission("nav:bookings") && (
          <li>
            <StyledNavLink to="/bookings">
              <HiOutlineCalendarDays />
              <span>Bookings</span>
            </StyledNavLink>
          </li>
        )}
        {hasPermission("nav:cabins") && (
          <li>
            <StyledNavLink to="/cabins">
              <HiOutlineHomeModern />
              <span>Cabins</span>
            </StyledNavLink>
          </li>
        )}
        {hasPermission("nav:guests") && (
          <li>
            <StyledNavLink to="/guests">
              <HiOutlineUserGroup />
              <span>Guests</span>
            </StyledNavLink>
          </li>
        )}
        {canAccessInbox && (
          <li>
            <StyledNavLink to="/inbox">
              <HiOutlineChatBubbleLeftRight />
              <span>Inbox</span>
              {unreadCount > 0 && <UnreadBadge>{unreadCount}</UnreadBadge>}
            </StyledNavLink>
          </li>
        )}
        {hasPermission("nav:copilot") && (
          <li>
            <StyledNavLink to="/copilot">
              <HiOutlineSparkles />
              <span>AI Copilot</span>
            </StyledNavLink>
          </li>
        )}
        {hasPermission("nav:users") && (
          <li>
            <StyledNavLink to="/users">
              <HiOutlineUser />
              <span>Staff</span>
            </StyledNavLink>
          </li>
        )}
        {hasPermission("nav:settings") && (
          <li>
            <StyledNavLink to="/settings">
              <HiOutlineCog6Tooth />
              <span>Settings</span>
            </StyledNavLink>
          </li>
        )}
      </NavList>
    </nav>
  );
}
