import styled from "styled-components";
import { formatCurrency } from "../../utils/helpers";
import CreateCabinForm from "./CreateCabinForm";
import CabinDetailModal from "./CabinDetailModal";
import { useDeleteCabin } from "./useDeleteCabin";
import { HiEye, HiPencil, HiSquare2Stack, HiTrash } from "react-icons/hi2";
import { useCreateCabin } from "./useCreateCabin";
import { useUser } from "../authentication/useUser";
import Modal from "../../ui/Modal";
import ConfirmDelete from "../../ui/ConfirmDelete";
import Table from "../../ui/Table";
import Menus from "../../ui/Menus";
import Tag from "../../ui/Tag";

const Img = styled.img`
  display: block;
  width: 7.2rem;
  height: 4.8rem;
  object-fit: cover;
  object-position: center;
  border-radius: var(--border-radius-sm);
  border: 1px solid var(--color-grey-200);
  box-shadow: var(--shadow-sm);
`;

const CabinInfo = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  min-width: 0;
`;

const Cabin = styled.div`
  font-family: var(--font-display);
  font-size: 1.9rem;
  font-weight: 600;
  color: var(--color-grey-800);
`;

const Description = styled.p`
  font-size: 1.2rem;
  color: var(--color-grey-500);
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
`;

const Stacked = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
`;

const SubText = styled.span`
  font-size: 1.15rem;
  color: var(--color-grey-500);
`;

const Price = styled.div`
  font-family: var(--font-mono);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--color-grey-800);
`;

const OriginalPrice = styled.span`
  font-family: var(--font-mono);
  font-size: 1.2rem;
  color: var(--color-grey-400);
  text-decoration: line-through;
`;

const Discount = styled.div`
  font-family: var(--font-mono);
  font-size: 1.2rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--color-green-700);
`;

export default function CabinRow({ cabin }) {
  const { hasPermission } = useUser();
  const { isDeleting, deleteCabin } = useDeleteCabin();
  const { createCabin } = useCreateCabin();
  const canCreate = hasPermission("cabins:create");
  const canEdit = hasPermission("cabins:edit");
  const canDelete = hasPermission("cabins:delete");

  const {
    id: cabinID,
    name,
    maxCapacity,
    regularPrice,
    discount = 0,
    image,
    description,
    isOccupiedNow,
    currentGuestName,
    bookingsCount = 0,
    totalRevenue = 0,
  } = cabin;

  const finalPrice = (regularPrice ?? 0) - discount;

  function handleDuplicate() {
    createCabin({
      name: `Copy of ${name}`,
      maxCapacity,
      regularPrice,
      discount,
      image,
      description,
    });
  }

  return (
    <Table.Row>
      <Img src={image} alt={`Cabin ${name}`} />
      <CabinInfo>
        <Cabin>Cabin {name}</Cabin>
        {description && <Description>{description}</Description>}
      </CabinInfo>

      <Stacked>
        <span>Fits up to {maxCapacity} guests</span>
        <SubText>
          {bookingsCount} bookings • {formatCurrency(totalRevenue)}
        </SubText>
      </Stacked>

      <Stacked>
        <Tag type={isOccupiedNow ? "green" : "silver"}>
          {isOccupiedNow ? "Occupied" : "Available"}
        </Tag>
        {isOccupiedNow && currentGuestName && (
          <SubText>{currentGuestName}</SubText>
        )}
      </Stacked>

      <Stacked>
        <Price>{formatCurrency(finalPrice)}</Price>
        {discount > 0 && (
          <OriginalPrice>{formatCurrency(regularPrice)}</OriginalPrice>
        )}
      </Stacked>

      {discount ? (
        <Discount>-{formatCurrency(discount)}</Discount>
      ) : (
        <span>&mdash;</span>
      )}

      <div>
        <Modal>
          <Menus.Menu>
            <Menus.Toggle id={cabinID} />
            <Menus.List id={cabinID}>
              <Modal.Open opens="detail">
                <Menus.Button icon={<HiEye />}>View details</Menus.Button>
              </Modal.Open>

              {canCreate && (
                <Menus.Button icon={<HiSquare2Stack />} onClick={handleDuplicate}>
                  Duplicate
                </Menus.Button>
              )}

              {canEdit && (
                <Modal.Open opens="edit">
                  <Menus.Button icon={<HiPencil />}>Edit</Menus.Button>
                </Modal.Open>
              )}

              {canDelete && (
                <Modal.Open opens="delete">
                  <Menus.Button icon={<HiTrash />}>Delete</Menus.Button>
                </Modal.Open>
              )}
            </Menus.List>

            <Modal.Window name="detail">
              <CabinDetailModal cabin={cabin} />
            </Modal.Window>

            <Modal.Window name="edit">
              <CreateCabinForm cabinToEdit={cabin} />
            </Modal.Window>

            <Modal.Window name="delete">
              <ConfirmDelete
                resourceName="cabins"
                disabled={isDeleting}
                onConfirm={() => deleteCabin(cabinID)}
              />
            </Modal.Window>
          </Menus.Menu>
        </Modal>
      </div>
    </Table.Row>
  );
}
