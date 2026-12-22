import { useToast } from "./Toast";

/** Browsers only offer the clipboard API over HTTPS. The old command also works in the home network. */
function copyTheOldWay(text: string): boolean {
  const area = document.createElement("textarea");
  area.value = text;
  area.className = "fixed opacity-0";
  // Everything outside an open modal dialog is inert and cannot be selected.
  const focused = document.activeElement;
  (document.querySelector("dialog[open]") ?? document.body).append(area);
  area.select();
  const copied = document.execCommand("copy");
  area.remove();
  if (focused instanceof HTMLElement) focused.focus();
  return copied;
}

export function useCopy() {
  const toast = useToast();
  return async (text: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(message);
    } catch {
      toast(copyTheOldWay(text) ? message : "Kopieren hat nicht geklappt. Markiere den Text und kopiere ihn von Hand.");
    }
  };
}
