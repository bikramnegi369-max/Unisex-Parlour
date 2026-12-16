export interface Role {
  id: string;
  name: string;
  description?: string;
  isSystem?: boolean;
  permissions: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface PermissionDependencyRef {
  key: string;
  name: string;
}

export interface PermissionDependencyEdge {
  anyOf: PermissionDependencyRef[];
  reason: string;
  unavailableImpact?: string;
  conditionId?: string;
  conditionActive?: boolean | null;
  conditionSource?: string;
}

export interface PermissionDependencies {
  mandatory: PermissionDependencyEdge[];
  conditional: PermissionDependencyEdge[];
  advisory: PermissionDependencyEdge[];
}

export type PermissionRelationshipCategory =
  | "page_access"
  | "initial_api"
  | "supporting_lookup"
  | "action_permission"
  | "cross_module_workflow"
  | "configuration_prerequisite"
  | "conditional_workflow"
  | "formal_mandatory"
  | "formal_conditional"
  | "advisory"
  | "endpoint_and"
  | "or_alternative"
  | "informational";

export interface PermissionRelationshipTarget {
  key: string;
  name: string;
  module?: string;
}

export interface PermissionRelationship {
  sourceKey?: string;
  anyOf: PermissionRelationshipTarget[];
  category: PermissionRelationshipCategory;
  relationshipLabel: string;
  formalClassification: "mandatory" | "conditional" | "advisory" | "informational";
  reason: string;
  evidence: string;
  condition?: string;
  conditionId?: string;
  conditionActive?: boolean | null;
  conditionSource?: string;
  unavailableImpact?: string;
  semantics?: "AND" | "OR" | "SINGLE";
  status: "verified" | "unresolved" | "pending_product_decision";
  selectable?: boolean;
}

export interface PermissionRelationshipCatalog {
  relationshipsByPermission: Record<string, PermissionRelationship[]>;
  permissionsIndex: Record<string, PermissionItem>;
}

export interface MissingDependencyDetail {
  parentKey: string;
  anyOf: string[];
  type: "mandatory" | "conditional";
  conditionId?: string;
  reason: string;
}

export interface PermissionItem {
  id?: string;
  key: string;
  name: string;
  module: string;
  description?: string;
  isCanonical?: boolean;
  dependencies?: PermissionDependencies;
  relationships?: PermissionRelationship[];
}

export interface CreateRolePayload {
  name: string;
  description?: string;
  permissions?: string[];
}

export interface UpdateRolePermissionsPayload {
  permissions: string[];
}

export interface GetPermissionsParams {
  page?: number;
  limit?: number;
  search?: string;
  module?: string;
}

export interface RoleListResponse {
  success: boolean;
  data: Role[];
}

export interface RoleDetailsResponse {
  success: boolean;
  data: Role;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PermissionsListResponse {
  success: boolean;
  data: PermissionItem[];
  meta?: PaginationMeta;
}

export interface PaginatedPermissionsResult {
  data: PermissionItem[];
  meta: PaginationMeta;
}

export interface PermissionModulesResponse {
  success: boolean;
  message?: string;
  data: string[];
}
