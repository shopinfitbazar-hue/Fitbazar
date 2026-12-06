import type {
  CartItemDto,
  CartSavingsNudgeDto,
  CheckoutPayloadDto,
  CouponValidationDto,
  CustomerProfileDto,
  DeviceRegistrationPayload,
  MobileAuthResponse,
  MobileStorefrontDto,
  NotificationDto,
  OrderDto,
  PaymentInitiationResponse,
  PaymentMethodAvailability,
  ProductListResponse,
  PublicProductQuery,
  PublicSearchQuery,
  PublicVendorSummary,
  SearchResponse,
  SupportTicketDto,
  WishlistItemDto,
} from "@fitbazar/shared-types";
import { toQueryString } from "@fitbazar/shared-utils";

type AccessTokenProvider = string | null | undefined | (() => string | null | undefined | Promise<string | null | undefined>);

export type FitBazarApiClientOptions = {
  baseUrl: string;
  getAccessToken?: AccessTokenProvider;
  refreshAccessToken?: () => Promise<string | null | undefined>;
  fetchImpl?: typeof fetch;
};

export type RequestOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
  accessToken?: string | null;
};

export class FitBazarApiError extends Error {
  status: number;
  payload: unknown;

  constructor(message: string, status: number, payload: unknown) {
    super(message);
    this.name = "FitBazarApiError";
    this.status = status;
    this.payload = payload;
  }
}

async function resolveAccessToken(provider: AccessTokenProvider) {
  if (typeof provider === "function") return provider();
  return provider;
}

function joinUrl(baseUrl: string, path: string) {
  const base = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  const nextPath = path.startsWith("/") ? path : `/${path}`;
  return `${base}${nextPath}`;
}

function readErrorMessage(payload: unknown, fallback: string) {
  if (payload && typeof payload === "object" && "error" in payload) {
    const error = (payload as { error?: unknown }).error;
    if (typeof error === "string" && error.trim()) return error;
  }

  return fallback;
}

export class FitBazarApiClient {
  private readonly baseUrl: string;
  private readonly getAccessToken?: AccessTokenProvider;
  private readonly refreshAccessToken?: () => Promise<string | null | undefined>;
  private readonly fetchImpl: typeof fetch;

  constructor(options: FitBazarApiClientOptions) {
    this.baseUrl = options.baseUrl;
    this.getAccessToken = options.getAccessToken;
    this.refreshAccessToken = options.refreshAccessToken;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private async fetchResponse(path: string, options: RequestOptions = {}) {
    const token = options.accessToken ?? (await resolveAccessToken(this.getAccessToken));
    const headers = new Headers(options.headers);

    if (options.body !== undefined && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }

    if (token && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    let response = await this.fetchImpl(joinUrl(this.baseUrl, path), {
      ...options,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });

    if (
      response.status === 401 &&
      token &&
      options.accessToken === undefined &&
      this.refreshAccessToken &&
      !path.startsWith("/api/mobile/v1/auth/")
    ) {
      const refreshedToken = await this.refreshAccessToken();
      if (refreshedToken) {
        headers.set("Authorization", `Bearer ${refreshedToken}`);
        response = await this.fetchImpl(joinUrl(this.baseUrl, path), {
          ...options,
          headers,
          body: options.body === undefined ? undefined : JSON.stringify(options.body),
        });
      }
    }

    if (!response.ok) {
      const error = await response.json().catch(() => null);
      throw new FitBazarApiError(readErrorMessage(error, "Request failed"), response.status, error);
    }

    return response;
  }

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const response = await this.fetchResponse(path, options);
    return (await response.json().catch(() => null)) as T;
  }

  async downloadOrderInvoice(orderId: string) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    try {
      const response = await this.fetchResponse(`/api/orders/${encodeURIComponent(orderId)}/invoice`, {
        headers: { Accept: "application/pdf" },
        redirect: "error",
        signal: controller.signal,
      });
      if (!/^application\/pdf(?:;|$)/i.test(response.headers.get("Content-Type") ?? "")) {
        throw new Error("The invoice response was not a PDF.");
      }
      return new Uint8Array(await response.arrayBuffer());
    } finally {
      clearTimeout(timeout);
    }
  }

  get<T>(path: string, options?: RequestOptions) {
    return this.request<T>(path, { ...options, method: "GET" });
  }

  post<T>(path: string, body?: unknown, options?: RequestOptions) {
    return this.request<T>(path, { ...options, method: "POST", body });
  }

  patch<T>(path: string, body?: unknown, options?: RequestOptions) {
    return this.request<T>(path, { ...options, method: "PATCH", body });
  }

  delete<T>(path: string, options?: RequestOptions) {
    return this.request<T>(path, { ...options, method: "DELETE" });
  }

  products(query: PublicProductQuery = {}) {
    return this.get<ProductListResponse>(`/api/products${toQueryString(query)}`);
  }

  mobileStorefront() {
    return this.get<MobileStorefrontDto>("/api/mobile/v1/storefront");
  }

  paymentMethods() {
    return this.get<{ methods: PaymentMethodAvailability }>("/api/payments/config");
  }

  initiatePayment(input: CheckoutPayloadDto) {
    return this.post<PaymentInitiationResponse>("/api/payments/initiate", input);
  }

  search(query: PublicSearchQuery) {
    return this.get<SearchResponse>(`/api/search${toQueryString(query)}`);
  }

  vendors(query: { page?: number; limit?: number; version?: string } = {}) {
    return this.get<{ vendors: PublicVendorSummary[]; total: number; page: number; totalPages: number }>(
      `/api/vendors${toQueryString(query)}`,
    );
  }

  cart() {
    return this.get<{ items: CartItemDto[] }>("/api/cart");
  }

  addCartItem(input: { productId: string; quantity?: number; size?: string; color?: string }) {
    return this.post<{ item: CartItemDto }>("/api/cart", input);
  }

  checkout(input: CheckoutPayloadDto) {
    return this.post<{ success: true; orders: OrderDto[] }>("/api/orders", input);
  }

  orders() {
    return this.get<{ orders: OrderDto[] }>("/api/orders");
  }

  mobileCart() {
    return this.get<{ items: CartItemDto[] }>("/api/mobile/v1/customer/cart");
  }

  addMobileCartItem(input: { productId: string; quantity?: number; size?: string; color?: string }) {
    return this.post<{ item: CartItemDto }>("/api/mobile/v1/customer/cart", input);
  }

  clearMobileCart() {
    return this.delete<{ success: true }>("/api/mobile/v1/customer/cart");
  }

  updateMobileCartItem(itemId: string, quantity: number) {
    return this.patch<{ item: CartItemDto }>(`/api/mobile/v1/customer/cart/${encodeURIComponent(itemId)}`, { quantity });
  }

  removeMobileCartItem(itemId: string) {
    return this.delete<{ success: true }>(`/api/mobile/v1/customer/cart/${encodeURIComponent(itemId)}`);
  }

  mobileOrders(query: { page?: number; pageSize?: number } = {}) {
    return this.get<{ orders: OrderDto[]; pagination?: unknown }>(`/api/mobile/v1/customer/orders${toQueryString(query)}`);
  }

  emailMobileOrderBill(orderId: string) {
    return this.post<{ success: true; alreadySent: boolean; invoiceNumber: string }>(`/api/orders/${encodeURIComponent(orderId)}/email-bill`);
  }

  mobileCheckout(input: CheckoutPayloadDto) {
    return this.post<{ success: true; orders: OrderDto[] }>("/api/mobile/v1/customer/orders", input);
  }

  notifications() {
    return this.get<{ notifications: NotificationDto[] }>("/api/notifications");
  }

  mobileNotifications() {
    return this.get<{ notifications: NotificationDto[] }>("/api/mobile/v1/notifications");
  }

  markMobileNotificationsRead() {
    return this.patch<{ success: true }>("/api/mobile/v1/notifications");
  }

  mobileProfile() {
    return this.get<{ user: CustomerProfileDto }>("/api/mobile/v1/customer/profile");
  }

  updateMobileProfile(input: { name?: string; phone?: string; image?: string }) {
    return this.patch<{ user: CustomerProfileDto }>("/api/mobile/v1/customer/profile", input);
  }

  mobileAddresses() {
    return this.get<{ addresses: import("@fitbazar/shared-types").AddressDto[] }>("/api/mobile/v1/customer/addresses");
  }

  createMobileAddress(input: import("@fitbazar/shared-types").AddressDto) {
    return this.post<{ address: import("@fitbazar/shared-types").AddressDto }>("/api/mobile/v1/customer/addresses", input);
  }

  updateMobileAddress(id: string, input: Partial<import("@fitbazar/shared-types").AddressDto>) {
    return this.patch<{ address: import("@fitbazar/shared-types").AddressDto }>(`/api/mobile/v1/customer/addresses/${encodeURIComponent(id)}`, input);
  }

  deleteMobileAddress(id: string) {
    return this.delete<{ success: true }>(`/api/mobile/v1/customer/addresses/${encodeURIComponent(id)}`);
  }

  searchAddressPlaces(input: string, sessionToken: string) {
    return this.get<{ suggestions: import("@fitbazar/shared-types").AddressPlaceSuggestionDto[] }>(`/api/maps/places${toQueryString({ input, sessionToken })}`);
  }

  getAddressPlace(placeId: string, sessionToken?: string) {
    return this.get<{ place: { formattedAddress?: string; district?: string; zone?: string; pincode?: string; location?: { latitude?: number; longitude?: number } } }>(`/api/maps/places${toQueryString({ placeId, sessionToken })}`);
  }

  reverseGeocodeAddress(latitude: number, longitude: number) {
    return this.get<import("@fitbazar/shared-types").ResolvedAddressPlaceDto>(`/api/maps/reverse-geocode${toQueryString({ latitude, longitude })}`);
  }

  mobileSupport() {
    return this.get<{ tickets: SupportTicketDto[] }>("/api/mobile/v1/customer/support");
  }

  createMobileSupport(input: { topic: string; orderNumber?: string; message: string }) {
    return this.post<{ success: true; ticket: SupportTicketDto }>("/api/mobile/v1/customer/support", input);
  }

  validateCoupon(code: string, subtotal: number) {
    return this.get<{ coupon: CouponValidationDto }>(`/api/cart/validate-coupon${toQueryString({ code, subtotal })}`);
  }

  mobileSavingsNudge() {
    return this.get<{ nudge: CartSavingsNudgeDto }>("/api/mobile/v1/customer/savings-nudge");
  }

  createMobileReview(input: { productId: string; rating: number; comment?: string }) {
    return this.post<{ review: unknown }>("/api/mobile/v1/customer/reviews", input);
  }

  mobileWishlist() {
    return this.get<{ wishlist: WishlistItemDto[] }>("/api/mobile/v1/customer/wishlist");
  }

  addMobileWishlistItem(input: { productId: string }) {
    return this.post<{ item: WishlistItemDto }>("/api/mobile/v1/customer/wishlist", input);
  }

  createMobileRestockAlert(input: { productId: string }) {
    return this.post<{ success: true }>("/api/mobile/v1/customer/restock-alerts", input);
  }

  removeMobileWishlistItem(idOrProductId: string) {
    return this.delete<{ success: true }>(`/api/mobile/v1/customer/wishlist/${encodeURIComponent(idOrProductId)}`);
  }

  mobileLogin(input: { email: string; password: string; app?: DeviceRegistrationPayload["app"]; deviceId?: string }) {
    return this.post<MobileAuthResponse>("/api/mobile/v1/auth/login", input);
  }

  mobileRegister(input: {
    name: string;
    email: string;
    phone?: string;
    password: string;
    confirmPassword: string;
    deviceId?: string;
  }) {
    return this.post<MobileAuthResponse & { verificationRequired?: boolean }>("/api/mobile/v1/auth/register", input);
  }

  mobileGoogleSignIn(input: { idToken: string; deviceId?: string }) {
    return this.post<MobileAuthResponse>("/api/mobile/v1/auth/google", input);
  }

  mobileGoogleExchange(input: { code: string; deviceId?: string }) {
    return this.post<MobileAuthResponse>("/api/mobile/v1/auth/google/exchange", input);
  }

  mobileRefresh(input: { refreshToken: string; deviceId?: string }) {
    return this.post<MobileAuthResponse>("/api/mobile/v1/auth/refresh", input);
  }

  registerDevice(input: DeviceRegistrationPayload) {
    return this.post<{ deviceToken: DeviceRegistrationPayload & { id: string; userId: string; lastSeenAt: string | Date } }>(
      "/api/mobile/v1/devices",
      input,
    );
  }
}

export function createFitBazarApiClient(options: FitBazarApiClientOptions) {
  return new FitBazarApiClient(options);
}
