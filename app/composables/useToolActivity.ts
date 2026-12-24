import type { ChlatState } from "~/lib/chlat/tokens";

/** What the open tool is really doing. The character beside its title acts it out. */
export const useToolActivity = () => useState<ChlatState>("tool-activity", () => "idle");

/** Called by a tool with its own flags, so the character can never claim work that is not happening. */
export function useReportToolActivity(source: { busy?: () => boolean; failed: () => boolean }) {
  const activity = useToolActivity();
  const read = () => [source.busy?.() ?? false, source.failed()] as const;
  watch(read, ([busy, failed], [wasBusy]) => {
    if (busy) activity.value = "loading";
    else if (failed) activity.value = "error";
    else activity.value = wasBusy ? "success" : "idle";
  });
  onBeforeUnmount(() => { activity.value = "idle"; });
}
