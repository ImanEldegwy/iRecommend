import { redirect } from "next/navigation";

/** Sign-up now happens by joining or starting a community. */
export default function OnboardingPage() {
  redirect("/communities");
}
