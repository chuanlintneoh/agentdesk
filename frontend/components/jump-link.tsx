import type { ComponentProps } from "react";
import { goTo } from "@/lib/focus";

/** A link to a part of this page */
export function JumpLink({ to, ...rest }: { to: string } & ComponentProps<"a">) {
  return (
    <a
      {...rest}
      href={`#${to}`}
      onClick={(event) => {
        event.preventDefault();
        goTo(to);
      }}
    />
  );
}
