import { useEffect, useState } from "react";
import { apiFetch } from "./api.js";

interface User {
  id: number;
  name: string;
  email: string;
  household_id: number;
}

export function useAuth() {
  const [user, setUser] = useState<User | null | undefined>(undefined); // undefined = loading

  function refetch() {
    apiFetch<User>("/api/auth/me")
      .then(setUser)
      .catch(() => setUser(null));
  }

  useEffect(refetch, []);

  return { user, setUser, refetch };
}
