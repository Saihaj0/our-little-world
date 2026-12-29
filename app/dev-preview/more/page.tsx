import { notFound } from "next/navigation";
import { MoreOfUsView } from "@/components/world/MoreOfUs";

/** Dev-only layout check with obviously fake titles. 404 in production. */
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <main><MoreOfUsView restored={[{ id: "x", title: "(fixture) A restored memory" }, { id: "y", title: "(fixture) Another one" }]} /></main>;
}
