import styled, { css } from "styled-components";
import { useSearchParams } from "react-router-dom";

const StyledFilter = styled.div`
  border: 1px solid var(--color-grey-200);
  background-color: var(--color-grey-0);
  box-shadow: var(--shadow-sm);
  border-radius: var(--border-radius-md);
  padding: 0.4rem;
  display: flex;
  gap: 0.4rem;
`;

const FilterButton = styled.button`
  background-color: transparent;
  color: var(--color-grey-600);
  border: none;

  ${(props) =>
    props.$active &&
    css`
      background-color: var(--color-brand-600);
      color: var(--color-brand-50);
      box-shadow: var(--shadow-sm);
    `}

  border-radius: var(--border-radius-sm);
  font-weight: 500;
  font-size: 1.35rem;
  padding: 0.55rem 1.2rem;
  transition: all 0.2s ease;

  &:hover:not(:disabled) {
    background-color: var(--color-grey-100);
    color: var(--color-grey-800);
  }
`;

export default function Filter({ filterField, options }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentFilter = searchParams.get(filterField) || options.at(0).value;

  function handleClick(value) {
    const nextSearchParams = new URLSearchParams(searchParams);
    nextSearchParams.set(filterField, value);
    if (nextSearchParams.get("page")) nextSearchParams.set("page", 1);
    setSearchParams(nextSearchParams);
  }

  return (
    <StyledFilter>
      {options.map((option) => (
        <FilterButton
          key={option.value}
          onClick={() => handleClick(option.value)}
          $active={option.value === currentFilter}
          disabled={option.value === currentFilter}
        >
          {option.label}
        </FilterButton>
      ))}
    </StyledFilter>
  );
}
