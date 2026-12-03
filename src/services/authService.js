import { apiRequest } from "./api.js";

/** The signed-in admin, or null. */
export async function fetchCurrentUser() {
  const { user } = await apiRequest("/api/auth/me");
  return user;
}

export async function login(email, password) {
  const { user } = await apiRequest("/api/auth/login", { method: "POST", body: { email, password } });
  return user;
}

export async function logout() {
  await apiRequest("/api/auth/logout", { method: "POST" });
}