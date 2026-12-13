import { apiFetch } from "./apiClient";

function buildCabinBody(cabin) {
  if (cabin.image instanceof File) {
    const formData = new FormData();
    formData.append("name", cabin.name ?? "");
    formData.append("maxCapacity", String(cabin.maxCapacity ?? 1));
    formData.append("regularPrice", String(cabin.regularPrice ?? 0));
    formData.append("discount", String(cabin.discount ?? 0));
    formData.append("description", cabin.description ?? "");
    formData.append("image", cabin.image);
    return formData;
  }

  return {
    name: cabin.name,
    maxCapacity: Number(cabin.maxCapacity),
    regularPrice: Number(cabin.regularPrice),
    discount: Number(cabin.discount ?? 0),
    description: cabin.description ?? "",
    image: cabin.image,
  };
}

export async function getCabins() {
  return apiFetch("/api/cabins");
}

export async function createCabin(newCabin) {
  return apiFetch("/api/cabins", {
    method: "POST",
    body: buildCabinBody(newCabin),
  });
}

export async function createEditCabin(newCabin, id) {
  const path = id ? `/api/cabins/${id}` : "/api/cabins";
  const method = id ? "PATCH" : "POST";

  return apiFetch(path, {
    method,
    body: buildCabinBody(newCabin),
  });
}

export async function deleteCabin(id) {
  return apiFetch(`/api/cabins/${id}`, {
    method: "DELETE",
  });
}

export async function getCabin(id) {
  return apiFetch(`/api/cabins/${id}`);
}
