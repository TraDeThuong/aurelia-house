import styled from "styled-components";
import { useDarkMode } from "../context/DarkModeContext";

const StyledLogo = styled.div`
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.8rem;
`;

const Img = styled.img`
  height: 8.4rem;
  width: auto;
  object-fit: contain;
`;

const BrandCaption = styled.span`
  font-family: var(--font-display);
  font-size: 1.5rem;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--color-brand-700);
`;

function Logo() {
  const { isDarkMode } = useDarkMode();
  const src = isDarkMode ? "/logo-dark.png" : "/logo-light.png";

  return (
    <StyledLogo>
      <Img src={src} alt="The Wild Oasis" />
      <BrandCaption>The Wild Oasis</BrandCaption>
    </StyledLogo>
  );
}

export default Logo;
