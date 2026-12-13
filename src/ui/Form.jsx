import styled, { css } from "styled-components";

const Form = styled.form`
  ${(props) =>
    props.type === "regular" &&
    css`
      padding: 2.8rem 3.6rem;
      background-color: var(--color-grey-0);
      border: 1px solid var(--color-grey-200);
      border-radius: var(--border-radius-md);
      box-shadow: var(--shadow-sm);
    `}

  ${(props) =>
    props.type === "modal" &&
    css`
      width: min(76rem, 90vw);
    `}

  overflow: hidden;
  font-size: 1.4rem;
`;

Form.defaultProps = {
  type: "regular",
};

export default Form;
