import styled from "styled-components";
import { Link } from "react-router-dom";
import LoginForm from "../features/authentication/LoginForm";
import Logo from "../ui/Logo";
import Heading from "../ui/Heading";
import DarkModeToggle from "../ui/DarkModeToggle";
import heroCabinImg from "../data/cabins/cabin-008.jpg";

const LoginLayout = styled.main`
  min-height: 100vh;
  display: grid;
  grid-template-columns: 1.1fr 1fr;
  background-color: var(--color-grey-50);
  position: relative;

  @media (max-width: 960px) {
    grid-template-columns: 1fr;
  }
`;

const VisualPane = styled.section`
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  padding: 5.6rem;
  background-color: #211d19;

  @media (max-width: 960px) {
    display: none;
  }
`;

const HeroPhoto = styled.img`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: saturate(0.88) brightness(0.76);
`;

const Scrim = styled.div`
  position: absolute;
  inset: 0;
  background: linear-gradient(
    180deg,
    rgba(33, 29, 25, 0.25) 0%,
    rgba(33, 29, 25, 0.82) 100%
  );
`;

const VisualCopy = styled.div`
  position: relative;
  z-index: 2;
  max-width: 46rem;
  color: #f5f0e8;
`;

const QuoteTitle = styled.h2`
  font-family: var(--font-display);
  font-size: 4.4rem;
  font-weight: 500;
  line-height: 1.1;
  color: #f5f0e8;
  margin-bottom: 1.6rem;
`;

const QuoteBody = styled.p`
  font-size: 1.5rem;
  line-height: 1.65;
  color: #e7dccb;
`;

const FormPane = styled.section`
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  padding: 4.8rem 3.2rem;
  position: relative;
`;

const ThemeCorner = styled.div`
  position: absolute;
  top: 2.4rem;
  right: 2.8rem;
`;

const FormCard = styled.div`
  width: 100%;
  max-width: 44rem;
  display: flex;
  flex-direction: column;
  gap: 2.8rem;
`;

const HeaderBlock = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.8rem;
  text-align: center;
`;

const Subtitle = styled.p`
  font-size: 1.4rem;
  color: var(--color-grey-500);
`;

function Login() {
  return (
    <LoginLayout>
      <VisualPane>
        <HeroPhoto src={heroCabinImg} alt="The Wild Oasis Sanctuary Cabin" />
        <Scrim />
        <VisualCopy>
          <QuoteTitle>A quiet sanctuary crafted in timber and stone.</QuoteTitle>
          <QuoteBody>
            Manage private cabin residences, bespoke guest stays, and daily
            hospitality operations from one calm workspace.
          </QuoteBody>
        </VisualCopy>
      </VisualPane>

      <FormPane>
        <ThemeCorner>
          <DarkModeToggle />
        </ThemeCorner>

        <FormCard>
          <HeaderBlock>
            <Logo />
            <Heading as="h4">Welcome back</Heading>
            <Subtitle>Sign in to the resort concierge console</Subtitle>
          </HeaderBlock>

          <LoginForm />

          <div style={{ textAlign: "center", paddingTop: "0.4rem" }}>
            <Link
              to="/stay"
              style={{
                fontSize: "1.4rem",
                fontWeight: 600,
                color: "var(--color-brand-700)",
                textDecoration: "underline",
              }}
            >
              Visit Public Guest Booking Portal &rarr;
            </Link>
          </div>
        </FormCard>
      </FormPane>
    </LoginLayout>
  );
}

export default Login;
