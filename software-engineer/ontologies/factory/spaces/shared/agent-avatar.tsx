/** @jsxImportSource react */
// An agent's avatar, the same one Tilde's agent registry draws: generated from the agent's id
// (or avatar seed) by @trytilde/agent-avatar, so an agent looks the same here as in Tilde.
import { AgentAvatar as Generated } from "@trytilde/agent-avatar";
import { cx } from "./ui.tsx";

/** `size` in pixels; `working` spins the orbit the registry shows on a busy agent. */
export function AgentAvatar({ id, size = 20, working = false, className }: { id: string; size?: number; working?: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={cx("inline-flex shrink-0 overflow-visible rounded-full", className)} style={{ width: size, height: size }}>
      <Generated id={id} state={working ? "working" : "idle"} paused={!working} className="size-full" />
    </span>
  );
}
