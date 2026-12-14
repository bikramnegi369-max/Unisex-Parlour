export interface Service {
  id: string;
  name: string;
  code?: string;
  description?: string;
  categoryId: string | { _id: string; name: string };
  duration: number; // in minutes
  pricing?: {
    basePrice: number;
    specialPrice?: number;
  };
  basePrice: number;
  displayOrder: number;
  gender: "male" | "female" | "unisex";
  isActive: boolean;
  branchId: string;
  organizationId: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AppointmentBookingServiceCategory {
  id: string;
  name: string;
  displayOrder: number;
}

export interface AppointmentBookingServices {
  services: Service[];
  categories: AppointmentBookingServiceCategory[];
}

export type ServicePayload = {
  name?: string;
  code?: string;
  serviceCode?: string;
  description?: string;
  categoryId?: string | { _id: string; name: string };
  duration?: number;
  gender?: "male" | "female" | "unisex";
  pricing?: {
    basePrice?: number;
    specialPrice?: number;
  };
  basePrice?: number;
  status?: "active" | "inactive";
  displayOrder?: number;
};

export interface ServiceAppointmentStats {
  total: number;
  completed: number;
  upcoming: number;
  totalRevenue: number;
}
