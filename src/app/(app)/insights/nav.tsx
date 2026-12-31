import { PageHead } from "@/components/bits";
import { Tabs } from "@/components/tabs";

export function InsightsNav({ active }: { active: "overview" | "week" | "patterns" | "progress" }) {
  return (
    <>
      <PageHead title="Insights" />
      <Tabs
        label="Insights"
        active={active}
        tabs={[
          { key: "overview", label: "Overview", href: "/insights" },
          { key: "week", label: "Weekly review", href: "/insights/week" },
          { key: "patterns", label: "Patterns", href: "/insights/patterns" },
          { key: "progress", label: "Progress", href: "/insights/progress" },
        ]}
      />
    </>
  );
}
