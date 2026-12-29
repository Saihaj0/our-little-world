"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { PersonId } from "@/lib/supabase/config";

interface SharedWorld {
  /** True once the Supabase backend is configured and a real account is signed in. */
  enabled: boolean;
  person: PersonId | null;
}

const Ctx = createContext<SharedWorld>({ enabled: false, person: null });

export function SharedWorldProvider({ enabled, person, children }: SharedWorld & { children: ReactNode }) {
  return <Ctx.Provider value={{ enabled, person }}>{children}</Ctx.Provider>;
}

export function useSharedWorld(): SharedWorld {
  return useContext(Ctx);
}
