import styled from "styled-components";
import { useSearchParams } from "react-router-dom";
import { HiEye, HiPencil, HiSquare2Stack, HiTrash } from "react-icons/hi2";
import Spinner from "../../ui/Spinner";
import CabinRow from "./CabinRow";
import CabinDetailModal from "./CabinDetailModal";
import CreateCabinForm from "./CreateCabinForm";
import { useCabins } from "./useCabins";
import { useDeleteCabin } from "./useDeleteCabin";
import { useCreateCabin } from "./useCreateCabin";
import Table from "../../ui/Table";
import Menus from "../../ui/Menus";
import Modal from "../../ui/Modal";
import ConfirmDelete from "../../ui/ConfirmDelete";
import Tag from "../../ui/Tag";
import Button from "../../ui/Button";
import Empty from "../../ui/Empty";
import { formatCurrency } from "../../utils/helpers";

const CardGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(31rem, 1fr));
  gap: 2.2rem;
`;

const CabinCard = styled.article`
  background-color: var(--color-grey-0);
  border: 1px solid var(--color-grey-200);
  border-radius: var(--border-radius-md);
  box-shadow: var(--shadow-sm);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;

  &:hover {
    transform: translateY(-2px);
    box-shadow: var(--shadow-md);
    border-color: var(--color-brand-500);
  }
`;

const CardMedia = styled.div`
  position: relative;
  height: 18rem;

  & img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
`;

const CardTagWrap = styled.div`
  position: absolute;
  top: 1.2rem;
  left: 1.2rem;
`;

const CardBody = styled.div`
  padding: 1.8rem 2rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  flex: 1;
`;

const CardTitleRow = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
`;

const CardTitle = styled.h3`
  font-family: var(--font-display);
  font-size: 2.2rem;
  font-weight: 600;
  color: var(--color-grey-800);
`;

const CardPrice = styled.span`
  font-family: var(--font-mono);
  font-size: 1.45rem;
  font-weight: 600;
  color: var(--color-brand-700);
`;

const CardDesc = styled.p`
  font-size: 1.3rem;
  color: var(--color-grey-600);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  flex: 1;
`;

const CardMeta = styled.div`
  display: flex;
  justify-content: space-between;
  font-size: 1.25rem;
  color: var(--color-grey-500);
  padding-top: 1rem;
  border-top: 1px solid var(--color-grey-200);
`;

const CardActions = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.8rem;
  padding: 1.2rem 2rem;
  background-color: var(--color-grey-50);
  border-top: 1px solid var(--color-grey-200);
`;

export default function CabinTable() {
  const [searchParams] = useSearchParams();
  const { isLoading, cabins } = useCabins();
  const { isDeleting, deleteCabin } = useDeleteCabin();
  const { createCabin } = useCreateCabin();

  if (isLoading) return <Spinner />;
  if (!cabins.length) return <Empty resourceName="cabins" />;

  // 1. FILTER & SEARCH
  const filterValue = searchParams.get("discount") || "all";
  const searchQuery = (searchParams.get("search") || "").trim().toLowerCase();
  const viewMode = searchParams.get("view") || "table";

  let filteredCabins = cabins;
  if (filterValue === "no-discount") {
    filteredCabins = filteredCabins.filter((cabin) => cabin.discount === 0);
  }
  if (filterValue === "with-discount") {
    filteredCabins = filteredCabins.filter((cabin) => cabin.discount > 0);
  }
  if (searchQuery) {
    filteredCabins = filteredCabins.filter(
      (cabin) =>
        cabin.name?.toLowerCase().includes(searchQuery) ||
        cabin.description?.toLowerCase().includes(searchQuery),
    );
  }

  // 2. SORT
  const sortBy = searchParams.get("sortBy") || "name-asc";
  const [field, direction] = sortBy.split("-");
  const modifier = direction === "asc" ? 1 : -1;
  const sortedCabins = [...filteredCabins].sort((a, b) => {
    const valA = a[field];
    const valB = b[field];
    if (typeof valA === "number" && typeof valB === "number") {
      return (valA - valB) * modifier;
    }
    return String(valA ?? "").localeCompare(String(valB ?? "")) * modifier;
  });

  if (viewMode === "cards") {
    return (
      <CardGrid>
        {sortedCabins.map((cabin) => {
          const finalPrice = (cabin.regularPrice ?? 0) - (cabin.discount ?? 0);
          return (
            <CabinCard key={cabin.id}>
              <CardMedia>
                <img src={cabin.image} alt={`Cabin ${cabin.name}`} />
                <CardTagWrap>
                  <Tag type={cabin.isOccupiedNow ? "green" : "silver"}>
                    {cabin.isOccupiedNow ? "Occupied" : "Available"}
                  </Tag>
                </CardTagWrap>
              </CardMedia>

              <CardBody>
                <CardTitleRow>
                  <CardTitle>Cabin {cabin.name}</CardTitle>
                  <CardPrice>{formatCurrency(finalPrice)}/đêm</CardPrice>
                </CardTitleRow>
                <CardDesc>{cabin.description || "No description."}</CardDesc>
                <CardMeta>
                  <span>Up to {cabin.maxCapacity} guests</span>
                  <span>
                    {cabin.bookingsCount ?? 0} bookings •{" "}
                    {formatCurrency(cabin.totalRevenue ?? 0)}
                  </span>
                </CardMeta>
              </CardBody>

              <CardActions>
                <Modal>
                  <Modal.Open opens="detail">
                    <Button size="small" variation="secondary">
                      <HiEye /> Details
                    </Button>
                  </Modal.Open>

                  <Button
                    size="small"
                    variation="secondary"
                    onClick={() =>
                      createCabin({
                        name: `Copy of ${cabin.name}`,
                        maxCapacity: cabin.maxCapacity,
                        regularPrice: cabin.regularPrice,
                        discount: cabin.discount,
                        image: cabin.image,
                        description: cabin.description,
                      })
                    }
                  >
                    <HiSquare2Stack /> Duplicate
                  </Button>

                  <Modal.Open opens="edit">
                    <Button size="small" variation="secondary">
                      <HiPencil /> Edit
                    </Button>
                  </Modal.Open>

                  <Modal.Open opens="delete">
                    <Button size="small" variation="danger">
                      <HiTrash />
                    </Button>
                  </Modal.Open>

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
                      onConfirm={() => deleteCabin(cabin.id)}
                    />
                  </Modal.Window>
                </Modal>
              </CardActions>
            </CabinCard>
          );
        })}
      </CardGrid>
    );
  }

  return (
    <Menus>
      <Table columns="0.6fr 1.8fr 1.4fr 1.2fr 1.1fr 0.9fr 3.2rem">
        <Table.Header>
          <div></div>
          <div>Cabin</div>
          <div>Capacity &amp; Stats</div>
          <div>Status</div>
          <div>Price</div>
          <div>Discount</div>
          <div></div>
        </Table.Header>
        <Table.Body
          data={sortedCabins}
          render={(cabin) => <CabinRow cabin={cabin} key={cabin.id} />}
        />
      </Table>
    </Menus>
  );
}
