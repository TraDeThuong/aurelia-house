import styled from "styled-components";
import { HiEye } from "react-icons/hi2";
import Table from "../../ui/Table";
import { Flag } from "../../ui/Flag";
import Tag from "../../ui/Tag";
import Modal from "../../ui/Modal";
import Button from "../../ui/Button";
import GuestDetailModal from "./GuestDetailModal";
import { formatCurrency } from "../../utils/helpers";

const Stacked = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.2rem;

  & span:first-child {
    font-weight: 600;
    color: var(--color-grey-800);
  }

  & span:last-child {
    font-size: 1.2rem;
    color: var(--color-grey-500);
  }
`;

const Mono = styled.div`
  font-family: var(--font-mono);
  font-size: 1.3rem;
  color: var(--color-grey-700);
`;

const Nation = styled.div`
  display: flex;
  align-items: center;
  gap: 0.8rem;
  font-weight: 500;
`;

const stayTagMap = {
  "in-house": { type: "green", label: "In-house" },
  upcoming: { type: "blue", label: "Upcoming" },
  past: { type: "silver", label: "Past guest" },
  none: { type: "silver", label: "New" },
};

export default function GuestRow({ guest = {} }) {
  const {
    id,
    fullName,
    email,
    nationalID,
    nationality,
    countryFlag,
    totalBookings = 0,
    totalSpent = 0,
    stayStatus = "none",
  } = guest;

  const badge = stayTagMap[stayStatus] ?? stayTagMap.none;

  return (
    <Table.Row>
      <Stacked>
        <span>{fullName || "-"}</span>
        <span>{email || "-"}</span>
      </Stacked>

      <Mono>{nationalID || "-"}</Mono>

      <Nation>
        {countryFlag && <Flag src={countryFlag} alt={`Flag of ${nationality}`} />}
        <span>{nationality || "-"}</span>
      </Nation>

      <Stacked>
        <span>
          {totalBookings} {totalBookings === 1 ? "stay" : "stays"}
        </span>
        <span>{formatCurrency(totalSpent)}</span>
      </Stacked>

      <Tag type={badge.type}>{badge.label}</Tag>

      <div>
        <Modal>
          <Modal.Open opens="guest-detail">
            <Button size="small" variation="secondary">
              <HiEye /> View
            </Button>
          </Modal.Open>
          <Modal.Window name="guest-detail">
            <GuestDetailModal guestId={id} />
          </Modal.Window>
        </Modal>
      </div>
    </Table.Row>
  );
}