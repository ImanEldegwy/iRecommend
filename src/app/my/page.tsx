import { redirect } from "next/navigation";

/** The personal home used to live here; it is now the main page. Old links keep working. */
export default async function OldMyHome({ searchParams }: PageProps<"/my">) {
  const q = (await searchParams).q;
  const query = typeof q === "string" && q ? `?${new URLSearchParams({ q })}` : "";
  redirect(`/${query}`);
}
