export interface AppUser {
  id: string;
  full_name: string;
  email: string;
  role: "super_admin" | "user";
}

const KEY = "cropwatch_user";

export const getUser = (): AppUser | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
};

export const setUser = (user: AppUser) => localStorage.setItem(KEY, JSON.stringify(user));

export const clearUser = () => localStorage.removeItem(KEY);
