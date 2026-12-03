"use client";

import { startTransition, type FormEvent } from "react";

/**
 * React resets a form after its `action` runs, which wipes what the user typed when the
 * server sends back an error. Submitting through onSubmit instead keeps every field
 * (text, choices, stars, files) so the user only fixes the wrong one.
 */
export function keepFormOnSubmit(action: (data: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  };
}
