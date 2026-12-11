import "./ShinyText.css";

export function ShinyText({ children }: { children: React.ReactNode }) {
  return <span className="shine-track">{children}</span>;
}
