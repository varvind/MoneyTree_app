export const AUTH_REDIRECT = "__AUTH_REDIRECT__";

export const clearAuthSession = () => {
  localStorage.removeItem("accessToken");
  localStorage.removeItem("userFirstName");
  localStorage.removeItem("userEmail");
  window.dispatchEvent(new Event("authchange"));
};

export const redirectToLogin = (navigate) => {
  clearAuthSession();
  navigate("/login", { replace: true });
};

export const isAuthRedirectResponse = (response) =>
  response?.type === "opaqueredirect" ||
  response?.status === 302 ||
  response?.status === 401;

export const parseApiError = async (response, fallbackMessage) => {
  if (isAuthRedirectResponse(response)) {
    return AUTH_REDIRECT;
  }

  const contentType = response.headers.get("content-type") || "";
  const raw = await response.text();

  if (raw.includes("/login?error=redirect") || raw.includes("error=redirect")) {
    return AUTH_REDIRECT;
  }

  if (contentType.includes("application/json")) {
    try {
      const parsed = JSON.parse(raw);
      return (
        parsed.error ||
        parsed.message ||
        parsed.exception ||
        fallbackMessage
      );
    } catch {
      return raw || fallbackMessage;
    }
  }

  return raw || fallbackMessage;
};
