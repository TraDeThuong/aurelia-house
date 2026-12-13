export function parsePagination(query, defaultPageSize = 10) {
  const page = Number(query.page);
  const pageSize = Number(query.pageSize) || defaultPageSize;

  if (!Number.isInteger(page) || page < 1) {
    return null;
  }

  return {
    skip: (page - 1) * pageSize,
    take: pageSize,
  };
}

export function parseSort(query, allowedFields, fallbackField = "id", fallbackDir = "asc") {
  const requestedField = query.sortBy;
  const field = allowedFields.includes(requestedField) ? requestedField : fallbackField;
  const direction = query.direction === "asc" || query.direction === "desc"
    ? query.direction
    : fallbackDir;

  return { [field]: direction };
}
