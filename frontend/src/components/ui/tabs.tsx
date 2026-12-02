import * as Radix from "@radix-ui/react-tabs";
import type { ReactNode } from "react";

interface Props {
  tabs: { id: string; label: string; content: ReactNode }[];
}

export function Tabs({ tabs }: Props) {
  return (
    <Radix.Root defaultValue={tabs[0]?.id} className="min-w-0">
      <Radix.List className="flex gap-4 overflow-x-auto border-b border-line px-4">
        {tabs.map((tab) => (
          <Radix.Trigger
            key={tab.id}
            value={tab.id}
            className="-mb-px whitespace-nowrap border-b-2 border-transparent py-2 text-muted hover:text-fg data-[state=active]:border-fg data-[state=active]:text-fg"
          >
            {tab.label}
          </Radix.Trigger>
        ))}
      </Radix.List>
      {tabs.map((tab) => (
        <Radix.Content key={tab.id} value={tab.id} className="p-4">{tab.content}</Radix.Content>
      ))}
    </Radix.Root>
  );
}
