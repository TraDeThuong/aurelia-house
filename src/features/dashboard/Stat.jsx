import styled from "styled-components";

const StyledStat = styled.div`
  background-color: var(--color-grey-0);
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-md);
  box-shadow: var(--shadow-sm);

  padding: 2rem 2.2rem;
  display: grid;
  grid-template-columns: 5.8rem 1fr;
  grid-template-rows: auto auto;
  column-gap: 1.8rem;
  row-gap: 0.6rem;
  align-items: center;
  transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;

  &:hover {
    transform: translateY(-2px);
    box-shadow: var(--shadow-md);
    border-color: var(--color-brand-500);
  }
`;

const Icon = styled.div`
  grid-row: 1 / -1;
  width: 5.8rem;
  height: 5.8rem;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(195, 167, 125, 0.25);

  background-color: var(--color-${(props) => props.color}-100);

  & svg {
    width: 2.6rem;
    height: 2.6rem;
    color: var(--color-${(props) => props.color}-700);
  }
`;

const Title = styled.h5`
  align-self: end;
  font-size: 1.15rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-weight: 600;
  color: var(--color-grey-500);
`;

const Value = styled.p`
  font-family: var(--font-display);
  font-size: 2.8rem;
  line-height: 1.05;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--color-grey-800);
`;

const Hint = styled.span`
  grid-column: 2;
  font-size: 1.2rem;
  color: var(--color-grey-500);
  font-weight: 500;
`;

function Stat({ icon, title, value, color, hint }) {
  return (
    <StyledStat>
      <Icon color={color}>{icon}</Icon>
      <Title>{title}</Title>
      <Value>{value}</Value>
      {hint && <Hint>{hint}</Hint>}
    </StyledStat>
  );
}

export default Stat;
