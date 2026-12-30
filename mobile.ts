export const isAndroid = () =>
  typeof document !== "undefined" &&
  document.querySelector('meta[name="st-runtime"]')?.getAttribute("content") ===
    "android";
export function native(action: string, details: object = {}) {
  if (!isAndroid()) return "";
  return (
    window.prompt("sourcetrail-v8", JSON.stringify({ action, ...details })) ||
    ""
  );
}
export function saveBytes(name: string, bytes: Uint8Array, type: string) {
  if (isAndroid()) {
    let str = "";
    for (let n = 0; n < bytes.length; n += 8192)
      str += String.fromCharCode(...bytes.subarray(n, n + 8192));
    if (native("save", { name, data: btoa(str) }) !== "ok")
      throw Error("Could not open the Android file picker.");
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type }));
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
