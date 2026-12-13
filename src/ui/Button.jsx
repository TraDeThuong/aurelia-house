import styled, { css } from "styled-components";

const sizes = {
  small: css`
    font-size: 1.2rem;
    padding: 0.6rem 1.2rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-align: center;
  `,
  medium: css`
    font-size: 1.4rem;
    padding: 1.1rem 2rem;
    font-weight: 600;
  `,
  large: css`
    font-size: 1.5rem;
    padding: 1.3rem 2.6rem;
    font-weight: 600;
    letter-spacing: 0.02em;
  `,
};

const variations = {
  primary: css`
    color: var(--color-brand-50);
    background-color: var(--color-brand-600);
    border: 1px solid var(--color-brand-600);

    &:hover:not(:disabled) {
      background-color: var(--color-brand-700);
      border-color: var(--color-brand-700);
      transform: translateY(-1px);
      box-shadow: var(--shadow-md);
    }
  `,
  secondary: css`
    color: var(--color-grey-700);
    background: var(--color-grey-0);
    border: 1px solid var(--color-grey-300);

    &:hover:not(:disabled) {
      background-color: var(--color-grey-100);
      border-color: var(--color-brand-500);
    }
  `,
  danger: css`
    color: #fbf8f3;
    background-color: var(--color-red-700);
    border: 1px solid var(--color-red-700);

    &:hover:not(:disabled) {
      background-color: var(--color-red-800);
      border-color: var(--color-red-800);
    }
  `,
};

const Button = styled.button`
  border-radius: var(--border-radius-sm);
  box-shadow: var(--shadow-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.8rem;
  transition: all 0.2s ease;

  &:active:not(:disabled) {
    transform: translateY(0);
  }

  ${(props) => sizes[props.size || "medium"]}
  ${(props) => variations[props.variation || props.variations || "primary"]}
`;

export default Button;
