import styled from "styled-components";
import Logo from "./Logo";
import MainNav from "./MainNav";

const StyledSidebar = styled.aside`
  background-color: var(--color-grey-0);
  padding: 3.2rem 2rem 2.4rem;
  border-right: 1px solid var(--color-grey-200);
  grid-row: 1 / -1;
  display: flex;
  flex-direction: column;
  gap: 3.2rem;
`;

const Divider = styled.div`
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    var(--color-brand-500),
    transparent
  );
  opacity: 0.45;
  margin: -1.2rem 1.2rem 0;
`;

const FooterNote = styled.div`
  margin-top: auto;
  padding: 1.4rem 1.6rem;
  border-top: 1px solid var(--color-grey-200);
  font-size: 1.2rem;
  color: var(--color-grey-500);
  letter-spacing: 0.04em;
  text-align: center;
`;

export default function SideBar() {
  return (
    <StyledSidebar>
      <Logo />
      <Divider />
      <MainNav />
      <FooterNote>Private Sanctuary Concierge</FooterNote>
    </StyledSidebar>
  );
}
