"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { openCommunityId } from "@/app/actions";

/**
 * Keeps the header in step with the page. The root layout (header, community name, theme) stays in the
 * browser while pages change, but pages always show the community that is open in the database. If it was
 * switched in another tab or on another device, the header would name one community while the page shows
 * another's recommendations and members. On every page change, and when the tab comes back into view,
 * this checks the open community and reloads the whole page if it changed.
 */
export function CommunitySync({ communityId }: { communityId: string | null }) {
  const pathname = usePathname();
  const first = useRef(true);

  useEffect(() => {
    async function check() {
      const current = await openCommunityId().catch(() => communityId);
      if (current !== communityId) window.location.reload();
    }
    function onVisible() {
      if (document.visibilityState === "visible") check();
    }
    if (first.current) first.current = false;
    else check();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [pathname, communityId]);

  return null;
}
