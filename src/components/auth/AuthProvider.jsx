import { useEffect, useMemo, useState } from "react";
import { Outlet } from "react-router-dom";
import { AuthContext } from "../../context/authContext.js";
import { fetchCurrentUser, login, logout } from "../../services/authService.js";
import { setUnauthorizedHandler } from "../../services/api.js";

/**
 * Knows who is signed in. Used as a layout ROUTE around the admin pages and /login only,
 * so respondents opening /f/… never trigger a sign-in check.
 */
export default function AuthProvider() {
  const [state, setState] = useState({ status: "loading", user: null }); // status: "loading" | "ready"

  // On first load: ask the server whether the cookie is a valid session.
  useEffect(() => {
    let ignore = false;
    fetchCurrentUser()
      .then((user) => {
        if (!ignore) setState({ status: "ready", user });
      })
      .catch(() => {
        if (!ignore) setState({ status: "ready", user: null });
      });
    return () => {
      ignore = true;
    };
  }, []);

  // If any admin request later says "401", treat the user as signed out (→ redirected to login).
  useEffect(() => {
    setUnauthorizedHandler(() => setState({ status: "ready", user: null }));
    return () => setUnauthorizedHandler(null);
  }, []);

  const value = useMemo(
    () => ({
      status: state.status,
      user: state.user,
      signIn: async (email, password) => {
        const user = await login(email, password);
        setState({ status: "ready", user });
        return user;
      },
      signOut: async () => {
        try {
          await logout();
        } finally {
          setState({ status: "ready", user: null }); // signed out locally even if the request failed
        }
      },
    }),
    [state]
  );

  return (
    <AuthContext.Provider value={value}>
      <Outlet />
    </AuthContext.Provider>
  );
}