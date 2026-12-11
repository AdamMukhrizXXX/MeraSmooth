import type { HTMLAttributes } from "react";

type Props = HTMLAttributes<HTMLDivElement> & { cair?: boolean };

export function GlassPanel({ cair = false, className = "", children, ...rest }: Props) {
  return (
    <div className={`kaca ${cair ? "kaca-cair" : ""} ${className}`} {...rest}>
      {children}
    </div>
  );
}
