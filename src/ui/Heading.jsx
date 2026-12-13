import styled, { css } from "styled-components";

const Heading = styled.h1`
  color: var(--color-grey-800);
  letter-spacing: -0.01em;

  ${(props) =>
    props.as === "h1" &&
    css`
      font-family: var(--font-display);
      font-size: 3.6rem;
      font-weight: 600;
      line-height: 1.15;
    `}

  ${(props) =>
    props.as === "h2" &&
    css`
      font-family: var(--font-display);
      font-size: 2.5rem;
      font-weight: 600;
      line-height: 1.25;
    `}

  ${(props) =>
    props.as === "h3" &&
    css`
      font-family: var(--font-display);
      font-size: 2.2rem;
      font-weight: 600;
      line-height: 1.3;
    `}

  ${(props) =>
    props.as === "h4" &&
    css`
      font-family: var(--font-display);
      font-size: 3.2rem;
      font-weight: 600;
      line-height: 1.2;
    `}
`;

export default Heading;
