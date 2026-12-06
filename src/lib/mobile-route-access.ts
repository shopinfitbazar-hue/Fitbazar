export function acceptsMobileSession(path: string, method: string, authorization: string | null) {
  if (!authorization || !/^Bearer [^\s]+$/.test(authorization)) return false;
  if (path === "/api/account/vendor-access-request") return method === "GET" || method === "POST";
  if (path === "/api/vendor/settings") return method === "GET" || method === "PUT";
  if (path === "/api/vendor/orders" || path === "/api/vendor/stats") return method === "GET";
  if (path === "/api/vendor/products") return method === "GET" || method === "POST";
  if (/^\/api\/vendor\/products\/[^/]+$/.test(path)) return method === "PUT" || method === "DELETE";
  if (/^\/api\/vendor\/orders\/[^/]+\/(status|payment)$/.test(path)) return method === "PATCH";
  return false;
}
