import { api } from "../services/api.js";
import { saveToken } from "../utils/authStorage.js";
import { useEffect } from "react";
import { getToken, removeToken } from "../utils/authStorage.js";
import { createContext, useContext, useState } from "react";
import { DEMO_OTP, KEYS, read, remove, write } from "../utils/storage.js";
import { createSalt, hashPassword, verifyPassword } from "../utils/password.js";

const AuthContext = createContext(null);

const normalizeEmail = (email) => email.trim().toLowerCase();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const toSession = (user) => ({ id: user.id, fullName: user.fullName, email: user.email, avatar: user.avatar || "" });
const readUsers = () => read(localStorage, KEYS.users, []);
const saveUsers = (users) => write(localStorage, KEYS.users, users);

// "Remember me" sessions live in localStorage; everything else ends with the browser tab.
function saveSession(session, remember) {
  remove(localStorage, KEYS.session);
  remove(sessionStorage, KEYS.session);
  write(remember ? localStorage : sessionStorage, KEYS.session, session);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [pending, setPending] = useState(() => read(sessionStorage, KEYS.pending));
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    const verifyToken = async () => {
      const token = getToken();

      // Token না থাকলে Login প্রয়োজন
      if (!token) {
        setUser(null);
        setAuthLoading(false);
        return;
      }

      try {
        // Backend থেকে Logged-in User যাচাই
        const response = await api.get("/auth/me");

        const userData = response.data.user;

        const loggedInUser = {
          id: userData.id || userData._id,
          fullname: userData.fullName || userData.fullname,
          email: userData.email,
          avatar: userData.avatar || ""
        };

        setUser(loggedInUser);
      } catch (error) {
        // Token Invalid বা Expired হলে Remove
        removeToken();
        setUser(null);
      } finally {
        setAuthLoading(false);
      }
    };

    verifyToken();
  }, []);

  // registration
  const register = async ({ fullName, email, password }) => {
    try {
      const normalizedEmail = normalizeEmail(email);

      const response = await api.post("/auth/registration", {
        fullName: fullName.trim(),
        email: normalizedEmail,
        password
      });

      const pendingRegistration = {
        userId: response.data.userId,
        email: response.data.email || normalizedEmail
      };

      write(sessionStorage, KEYS.pending, pendingRegistration);
      setPending(pendingRegistration);

      return response.data;
    } catch (error) {
      const message = error.response?.data?.message || error.response?.data?.error || "Registration failed. Please try again.";

      throw new Error(message);
    }
  };

  // verify registration
  const verifyRegistration = async (code) => {
    if (!pending) {
      throw new Error("No pending registration was found.");
    }

    try {
      const response = await api.post("/auth/verify-email", {
        userId: pending.userId,
        otp: code
      });

      // Clear pending registration after successful verification
      remove(sessionStorage, KEYS.pending);
      setPending(null);

      return response.data;
    } catch (error) {
      const message = error.response?.data?.message || error.response?.data?.error || "OTP verification failed. Please try again.";

      throw new Error(message);
    }
  };

  //resend registration otp function
  const resendRegistrationOtp = async () => {
    if (!pending) {
      throw new Error("No pending registration was found.");
    }

    try {
      const response = await api.post("/auth/resend-otp", {
        userId: pending.userId
      });

      return response.data;
    } catch (error) {
      const message = error.response?.data?.message || error.response?.data?.error || "Failed to resend OTP. Please try again.";

      throw new Error(message);
    }
  };

  // login function

  const login = async (email, password, rememberMe) => {
    try {
      const response = await api.post("/auth/login", {
        email: email.trim().toLowerCase(),
        password,
        rememberMe
      });

      const { token, user: userData } = response.data;

      // Save JWT Token
      saveToken(token, rememberMe);

      // Save User Information
      const loggedInUser = {
        id: userData.id || userData._id,
        fullname: userData.fullName || userData.fullname,
        email: userData.email,
        avatar: userData.avatar || ""
      };

      setUser(loggedInUser);

      return response.data;
    } catch (error) {
      const message = error.response?.data?.message || error.response?.data?.error || "Login failed. Please try again.";

      throw new Error(message);
    }
  };

  //request password function
  const requestPasswordReset = async (email) => {
    try {
      const normalizedEmail = normalizeEmail(email);

      const response = await api.post("/auth/forgot-password", {
        email: normalizedEmail
      });

      // Save email for the next reset steps
      write(sessionStorage, KEYS.reset, normalizedEmail);

      return response.data;
    } catch (error) {
      const message =
        error.response?.data?.message || error.response?.data?.error || "Failed to send password reset OTP. Please try again.";

      throw new Error(message);
    }
  };

  // Verify Password Reset OTP
  const verifyResetOtp = async (otp) => {
    try {
      const email = read(sessionStorage, KEYS.reset);

      if (!email) {
        throw new Error("Reset session expired. Request a new OTP.");
      }

      const response = await api.post("/auth/verify-reset-otp", {
        email,
        otp
      });

      // Save resetToken for the next step
      write(sessionStorage, "resetToken", response.data.resetToken);

      return response.data;
    } catch (error) {
      const message = error.response?.data?.message || error.response?.data?.error || error.message || "OTP verification failed.";

      throw new Error(message);
    }
  };

  // Reset Password
  const resetPassword = async (password, confirmPassword) => {
    try {
      const resetToken = read(sessionStorage, "resetToken");

      if (!resetToken) {
        throw new Error("Reset session expired. Please verify your OTP again.");
      }

      const response = await api.post("/auth/reset-password", {
        resetToken,
        newPassword: password,
        confirmPassword
      });

      // Remove reset session after successful password update
      remove(sessionStorage, KEYS.reset);
      remove(sessionStorage, "resetToken");

      return response.data;
    } catch (error) {
      const message =
        error.response?.data?.message || error.response?.data?.error || error.message || "Password reset failed. Please try again.";

      throw new Error(message);
    }
  };

  const updateProfile = (updates) => {
    if (!user) return;
    const updated = { ...user, ...updates };
    setUser(updated);
    [localStorage, sessionStorage].forEach((store) => {
      if (store.getItem(KEYS.session)) write(store, KEYS.session, updated);
    });
    const users = readUsers();
    const index = users.findIndex((item) => item.id === user.id);
    if (index >= 0) {
      users[index] = { ...users[index], ...updates };
      saveUsers(users);
    }
  };

  // Logout function
  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch (error) {
      console.error("Logout API Error:", error.response?.data?.message || error.message);
    } finally {
      removeToken();
      setUser(null);
      remove(localStorage, KEYS.session);
      remove(sessionStorage, KEYS.session);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authLoading,
        pending,
        register,
        verifyRegistration,
        resendRegistrationOtp,
        login,
        requestPasswordReset,
        verifyResetOtp,
        resetPassword,
        updateProfile,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
