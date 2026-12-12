import { LuMoon, LuSun } from "react-icons/lu";
import { setTheme, useTheme } from "../utils/theme";

const ThemeToggle = ({ className = "" }: { className?: string }) => {
  const dark = useTheme() === "dark";
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-xl transition-colors ${className}`}
    >
      {dark ? <LuSun aria-hidden /> : <LuMoon aria-hidden />}
    </button>
  );
};

export default ThemeToggle;
