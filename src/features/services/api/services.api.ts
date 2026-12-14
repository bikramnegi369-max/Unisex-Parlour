import { apiClient } from "@/lib/api/axios";
import type { ApiResponse, PaginatedResponse } from "@/types/api.types";
import type {
  AppointmentBookingServices,
  Service,
  ServicePayload,
} from "../types/service.types";
import type { ServiceFilters } from "../types/filters.types";

export interface RawServiceDTO {
  _id?: string;
  id?: string;
  name?: string;
  serviceCode?: string;
  code?: string;
  description?: string;
  categoryId?: string | { _id?: string; name?: string; id?: string } | null;
  duration?: number;
  pricing?: {
    basePrice?: number;
    specialPrice?: number;
  };
  basePrice?: number;
  gender?: "male" | "female" | "unisex" | string;
  status?: "active" | "inactive" | string;
  isActive?: boolean;
  isDeleted?: boolean;
  displayOrder?: number;
  branchId?: string;
  organizationId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const mapServiceDTO = (item: RawServiceDTO | null | undefined): Service => {
  if (!item) return item as unknown as Service;

  const catId =
    typeof item.categoryId === "object" && item.categoryId !== null
      ? (item.categoryId as { _id?: string; id?: string })._id ||
        (item.categoryId as { _id?: string; id?: string }).id ||
        ""
      : item.categoryId || "";

  const basePrice = item.pricing?.basePrice ?? item.basePrice ?? 0;
  const isActive =
    typeof item.isActive === "boolean"
      ? item.isActive
      : item.status === "active" || item.status === undefined;

  const gender: "male" | "female" | "unisex" =
    item.gender === "male" || item.gender === "female" || item.gender === "unisex"
      ? item.gender
      : "unisex";

  return {
    id: item._id || item.id || "",
    name: item.name || "",
    code: item.serviceCode || item.code || "",
    description: item.description,
    categoryId: catId,
    duration: item.duration ?? 0,
    pricing: {
      basePrice,
      specialPrice: item.pricing?.specialPrice,
    },
    basePrice,
    displayOrder: item.displayOrder ?? 0,
    gender,
    isActive,
    branchId: item.branchId || "",
    organizationId: item.organizationId || "",
    createdAt: item.createdAt || "",
    updatedAt: item.updatedAt || "",
  };
};

// Keep mapIdKey as alias for mapServiceDTO for compatibility
export const mapIdKey = mapServiceDTO;

export const getServices = async (
  params: ServiceFilters = {},
): Promise<PaginatedResponse<Service>> => {
  const { data } = await apiClient.get<PaginatedResponse<RawServiceDTO>>("/services", {
    params,
    branchScope: "none",
  });
  return {
    ...data,
    data: (data.data || []).map((s) => mapServiceDTO(s)),
  };
};

export const getAppointmentBookingServices = async (params: {
  branchId: string;
  customerGender?: "male" | "female" | "other" | "prefer_not_to_say";
}): Promise<AppointmentBookingServices> => {
  const { data } = await apiClient.get<{
    success: boolean;
    data: {
      services: RawServiceDTO[];
      categories: Array<{ _id?: string; id?: string; name: string; displayOrder?: number }>;
    };
  }>("/appointments/booking-lookups/services", {
    params,
    branchScope: { type: "branch", branchId: params.branchId },
  });

  return {
    services: (data.data.services || []).map(mapServiceDTO),
    categories: (data.data.categories || []).map((category) => ({
      id: category._id || category.id || "",
      name: category.name,
      displayOrder: category.displayOrder ?? 0,
    })),
  };
};

export const getService = async (id: string): Promise<Service> => {
  const { data } = await apiClient.get<ApiResponse<RawServiceDTO>>(`/services/${id}`, {
    branchScope: "none",
  });
  return mapServiceDTO(data.data);
};

export const createService = async (payload: ServicePayload): Promise<Service> => {
  const catId =
    typeof payload.categoryId === "object" && payload.categoryId !== null
      ? (payload.categoryId as { _id?: string; id?: string })._id ||
        (payload.categoryId as { _id?: string; id?: string }).id ||
        ""
      : payload.categoryId || "";

  const basePrice = payload.basePrice ?? payload.pricing?.basePrice ?? 0;

  const flatPayload: Record<string, unknown> = {
    name: payload.name,
    categoryId: catId,
    duration: payload.duration,
    basePrice,
    gender: payload.gender || "unisex",
  };

  if (payload.code || payload.serviceCode) {
    flatPayload.serviceCode = payload.code || payload.serviceCode;
  }
  if (payload.description !== undefined) {
    flatPayload.description = payload.description;
  }
  if (payload.displayOrder !== undefined) {
    flatPayload.displayOrder = payload.displayOrder;
  }

  const { data } = await apiClient.post<ApiResponse<RawServiceDTO>>("/services", flatPayload, {
    branchScope: "none",
  });
  return mapServiceDTO(data.data);
};

export const updateService = async (
  id: string,
  payload: ServicePayload,
): Promise<Service> => {
  const nestedPayload: Record<string, unknown> = {};

  if (payload.name !== undefined) nestedPayload.name = payload.name;
  if (payload.description !== undefined) nestedPayload.description = payload.description;
  if (payload.categoryId !== undefined) {
    nestedPayload.categoryId =
      typeof payload.categoryId === "object" && payload.categoryId !== null
        ? (payload.categoryId as { _id?: string; id?: string })._id ||
          (payload.categoryId as { _id?: string; id?: string }).id
        : payload.categoryId;
  }
  if (payload.duration !== undefined) nestedPayload.duration = payload.duration;
  if (payload.gender !== undefined) nestedPayload.gender = payload.gender;
  if (payload.displayOrder !== undefined) nestedPayload.displayOrder = payload.displayOrder;
  if (payload.status !== undefined) nestedPayload.status = payload.status;

  if (payload.pricing?.basePrice !== undefined) {
    nestedPayload.pricing = { basePrice: payload.pricing.basePrice };
  } else if (payload.basePrice !== undefined) {
    nestedPayload.pricing = { basePrice: payload.basePrice };
  }

  const { data } = await apiClient.put<ApiResponse<RawServiceDTO>>(`/services/${id}`, nestedPayload, {
    branchScope: "none",
  });
  return mapServiceDTO(data.data);
};

export const updateServiceStatus = async (
  id: string,
  isActive: boolean,
): Promise<Service> => {
  const { data } = await apiClient.put<ApiResponse<RawServiceDTO>>(
    `/services/${id}`,
    { status: isActive ? "active" : "inactive" },
    { branchScope: "none" },
  );
  return mapServiceDTO(data.data);
};

export const deleteService = async (id: string): Promise<void> => {
  await apiClient.delete(`/services/${id}`, {
    branchScope: "none",
  });
};

export const reactivateService = async (id: string): Promise<Service> => {
  const { data } = await apiClient.patch<ApiResponse<RawServiceDTO>>(
    `/services/${id}/reactivate`,
    {},
    { branchScope: "none" },
  );
  return mapServiceDTO(data.data);
};
