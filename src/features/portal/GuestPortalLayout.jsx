import styled from "styled-components";
import { Link, NavLink, Outlet } from "react-router-dom";
import DarkModeToggle from "../../ui/DarkModeToggle";
import { useDarkMode } from "../../context/DarkModeContext";
import GuestChatWidget from "./GuestChatWidget";

const Shell = styled.div`
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background-color: var(--color-grey-50);
  color: var(--color-grey-700);
`;

const TopBar = styled.header`
  position: sticky;
  top: 0;
  z-index: 40;
  background-color: var(--color-grey-0);
  border-bottom: 1px solid var(--color-grey-200);
  backdrop-filter: blur(10px);
`;

const TopInner = styled.div`
  max-width: 124rem;
  margin: 0 auto;
  padding: 1.4rem 2.8rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 2rem;

  @media (max-width: 720px) {
    padding: 1.2rem 1.8rem;
  }
`;

const BrandLink = styled(Link)`
  display: flex;
  align-items: center;
  gap: 1.2rem;

  & img {
    height: 4.2rem;
    width: auto;
  }
`;

const BrandText = styled.div`
  display: flex;
  flex-direction: column;
  line-height: 1.15;
`;

const BrandTitle = styled.span`
  font-family: var(--font-display);
  font-size: 2.2rem;
  font-weight: 600;
  color: var(--color-grey-900);
  letter-spacing: 0.02em;
`;

const BrandSub = styled.span`
  font-size: 1.1rem;
  text-transform: uppercase;
  letter-spacing: 0.14em;
  color: var(--color-brand-700);
`;

const NavGroup = styled.nav`
  display: flex;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
`;

const PortalLink = styled(NavLink)`
  padding: 0.8rem 1.4rem;
  border-radius: var(--border-radius-sm);
  font-size: 1.4rem;
  font-weight: 500;
  color: var(--color-grey-600);
  border: 1px solid transparent;
  transition: all 0.2s ease;

  &:hover {
    color: var(--color-grey-900);
    background-color: var(--color-grey-100);
  }

  &.active {
    color: var(--color-brand-800);
    background-color: var(--color-brand-100);
    border-color: var(--color-brand-200);
    font-weight: 600;
  }
`;

const StaffLink = styled(Link)`
  padding: 0.8rem 1.4rem;
  border-radius: var(--border-radius-sm);
  font-size: 1.35rem;
  font-weight: 600;
  border: 1px solid var(--color-grey-300);
  color: var(--color-grey-700);
  background-color: var(--color-grey-0);

  &:hover {
    border-color: var(--color-brand-500);
    background-color: var(--color-grey-50);
  }
`;

const MainContent = styled.main`
  flex: 1;
`;

const Footer = styled.footer`
  border-top: 1px solid var(--color-grey-200);
  background-color: var(--color-grey-0);
  padding: 2.8rem;
  margin-top: 4.8rem;
`;

const FooterInner = styled.div`
  max-width: 124rem;
  margin: 0 auto;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 1.6rem;
  font-size: 1.3rem;
  color: var(--color-grey-500);
`;

export default function GuestPortalLayout() {
  const { isDarkMode } = useDarkMode();

  return (
    <Shell>
      <TopBar>
        <TopInner>
          <BrandLink to="/stay">
            <img
              src={isDarkMode ? "/logo-dark.png" : "/logo-light.png"}
              alt="The Wild Oasis"
            />
            <BrandText>
              <BrandTitle>The Wild Oasis</BrandTitle>
              <BrandSub>Đà Lạt Highland Sanctuary</BrandSub>
            </BrandText>
          </BrandLink>

          <NavGroup>
            <PortalLink to="/stay" end>
              Residences
            </PortalLink>
            <PortalLink to="/stay/lookup">Find Reservation</PortalLink>
            <StaffLink to="/login">Staff Console</StaffLink>
            <DarkModeToggle />
          </NavGroup>
        </TopInner>
      </TopBar>

      <MainContent>
        <Outlet />
      </MainContent>

      <Footer>
        <FooterInner>
          <span>
            The Wild Oasis Đà Lạt • Hồ Tuyền Lâm, Phường 4, TP. Đà Lạt
          </span>
          <span>
            Concierge: concierge@thewildoasis.vn • +84 263 388 9999
          </span>
        </FooterInner>
      </Footer>

      <GuestChatWidget />
    </Shell>
  );
}
