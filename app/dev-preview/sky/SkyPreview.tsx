"use client";
import SkyScene from "@/components/sky/SkyScene";
import type { ComponentProps } from "react";

export default function SkyPreview(props: Omit<ComponentProps<typeof SkyScene>, "onWish">) {
  return <SkyScene {...props} onWish={() => undefined} />;
}
