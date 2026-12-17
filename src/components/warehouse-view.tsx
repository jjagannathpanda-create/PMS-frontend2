"use client";

import * as React from "react";
import type { User } from "@/lib/types";
import { AppShell } from "@/components/app-shell";
import { WarehouseTab } from "@/components/warehouse-tab";

export function WarehouseView({ user }: { user: User }) {
  return (
    <AppShell
      user={user}
      title="Indent"
      description="Manage Indent stock and track medicine shipments (Requested → In Transit → Arrived) to Pharmacy Store"
    >
      <WarehouseTab user={user} />
    </AppShell>
  );
}
