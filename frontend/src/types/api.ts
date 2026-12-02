export const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
export type HttpMethod = (typeof HTTP_METHODS)[number];

export interface MockEndpoint {
  id: number;
  name: string;
  method: HttpMethod;
  path: string;
  statusCode: number;
  responseBody: string | null;
  responseHeaders: Record<string, string>;
  description: string | null;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export type EndpointInput = Omit<MockEndpoint, "id" | "createdAt" | "updatedAt">;

export interface RequestSummary {
  id: number;
  endpointId: number | null;
  method: string;
  path: string;
  responseStatus: number;
  responseTimeMs: number;
  createdAt: string;
}

export interface RequestDetail extends RequestSummary {
  endpointName: string | null;
  queryParameters: Record<string, string[]>;
  requestHeaders: Record<string, string[]>;
  requestBody: string | null;
  responseHeaders: Record<string, string>;
  responseBody: string | null;
}

export interface Page<T> {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface DashboardStats {
  totalEndpoints: number;
  activeEndpoints: number;
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  averageResponseTimeMs: number;
}

export interface Health {
  status: "UP" | "DOWN";
  version: string;
  authRequired: boolean;
}

export interface FieldIssue {
  field: string;
  message: string;
}

export interface RequestFilters {
  method?: string;
  status?: string;
  path?: string;
  endpointId?: string;
  from?: string;
  to?: string;
  page?: number;
  size?: number;
}
