import { Outlet } from "react-router-dom";
import Header from "./Header";
import SideBar from "./SideBar";
import styled from "styled-components";
import { useRealtimeBookings } from "../hooks/useRealtimeBookings";
import { useRealtimeChatInbox } from "../hooks/useRealtimeChatInbox";

const StyledAppLayout = styled.div`
  display: grid;
  grid-template-columns: 27rem 1fr;
  grid-template-rows: auto 1fr;
  height: 100vh;
  background-color: var(--color-grey-50);

  @media (max-width: 960px) {
    grid-template-columns: 21rem 1fr;
  }

  @media (max-width: 720px) {
    grid-template-columns: 1fr;
    grid-template-rows: auto auto 1fr;
    height: auto;
    min-height: 100vh;
  }
`;

const Main = styled.main`
  background-color: var(--color-grey-50);
  padding: 3.6rem 4.8rem 6.4rem;
  overflow-y: auto;

  @media (max-width: 960px) {
    padding: 2.4rem 2.4rem 4.8rem;
  }
`;

const Container = styled.div`
  max-width: 128rem;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 3.2rem;
`;

export default function AppLayout() {
  useRealtimeBookings();
  useRealtimeChatInbox();

  return (
    <StyledAppLayout>
      <Header />
      <SideBar />
      <Main>
        <Container>
          <Outlet />
        </Container>
      </Main>
    </StyledAppLayout>
  );
}
