export interface AppUser {
  id: string;
  full_name: string;
  email: string;
  role: Role;
  token: string;
}

export type Role = "super_admin" | "lgu" | "sarai" | "user";

const KEY = "cropwatch_user";

// "Remember me" → localStorage (survives browser restart); otherwise sessionStorage (cleared on tab close).
const read = (store: Storage) => {
  try {
    return JSON.parse(store.getItem(KEY) ?? "null") as AppUser | null;
  } catch {
    return null;
  }
};

export const getUser = (): AppUser | null => read(localStorage) ?? read(sessionStorage);

export const setUser = (user: AppUser, remember: boolean) => {
  clearUser();
  (remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(user));
};

export const clearUser = () => {
  localStorage.removeItem(KEY);
  sessionStorage.removeItem(KEY);
};

export const homePath = (role: Role) =>
  role === "super_admin" ? "/super-admin" : role === "sarai" ? "/sarai" : "/dashboard";
